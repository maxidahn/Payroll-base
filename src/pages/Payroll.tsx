import { isAguinaldoPeriod, pendingAguinaldo } from '../../supabase/functions/_shared/aguinaldo';
import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { EmptyState } from '@/components/admin/EmptyState';
import { PageHeader } from '@/components/admin/PageHeader';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DollarSign, CheckCircle, ChevronLeft, ChevronRight, Calendar, Building2, Briefcase, TrendingUp, TrendingDown, Minus, User, Gift, Info, CreditCard, FileSpreadsheet, Download, Pencil } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { type EmployeeOption } from '@/components/EmployeeSearchSelect';
import { PayrollToolbar } from '@/components/PayrollToolbar';
import { PaymentConfirmationDialog } from '@/components/PaymentConfirmationDialog';
import { ResponsiveTooltip } from '@/components/ui/responsive-tooltip';
import { format, differenceInDays, startOfYear, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import type ExcelJSType from 'exceljs';

import { printPayrollReceipts } from '@/lib/generatePayrollReceipts';
import { fetchEmployerContributions } from '@/lib/employerContributions';
import { buildReceiptMaps } from '@/lib/payrollReceiptBuilder';

import { BonusExclusionDialog } from '@/components/BonusExclusionDialog';
import { BulkPaymentDialog } from '@/components/BulkPaymentDialog';
import { logoClaroUrl } from '@/lib/empresa';
import { PayrollProgress, PaidMark } from '@/components/dashboard/PayrollMotion';
import { AguinaldoCard } from '@/components/dashboard/AguinaldoCard';
import { PayrollResponsiveCard } from '@/components/dashboard/PayrollResponsiveCard';
import { paymentProgressCounts } from '@/lib/payrollPresentation';

interface PayrollItem {
  id: string;
  employee_id: string;
  periodo: string;
  fecha_inicio: string;
  fecha_fin: string;
  dias_trabajados: number;
  salario_quincenal_calculado: number;
  bonos: number;
  descuentos: number;
  adelantos: number;
  aguinaldo: number;
  aguinaldo_pagado: boolean;
  total_pagar: number;
  pagado: boolean;
  comentarios: string | null;
  employees: {
    nombre: string;
    apellido: string;
    puesto: string;
    sucursal: string;
    fecha_ingreso: string;
    salario_mensual: number;
    tarjeta: string | null;
    cuenta_bancaria: string | null;
    banco: string | null;
    banco_tarjeta: string | null;
    rfc: string | null;
    bono_puntualidad: number | null;
    bono_productividad: number | null;
    asistencia_requerida: boolean;
  };
}

const Payroll = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [payrollItems, setPayrollItems] = useState<PayrollItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPeriod, setCurrentPeriod] = useState('');
  const [processingPayment, setProcessingPayment] = useState<string | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const [viewMode, setViewMode] = useState<'table' | 'cards' | 'compact' | 'excel'>('cards');
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [selectedPayroll, setSelectedPayroll] = useState<PayrollItem | null>(null);
  const [payrollDetails, setPayrollDetails] = useState<{
    advances: any[];
    deductions: any[];
    compensationExtras: any[];
    attendanceIncidents: { fecha: string; tipo: 'ausencia' | 'retardo'; detalle?: string; montoDescontado?: number }[];
    diasVacaciones: number;
  }>({ advances: [], deductions: [], compensationExtras: [], attendanceIncidents: [], diasVacaciones: 0 });
  // Track excluded bonuses per employee
  const [excludedBonuses, setExcludedBonuses] = useState<Record<string, { puntualidad: boolean; productividad: boolean; puntualidadPct?: number; productividadPct?: number; puntualidadComentario?: string; productividadComentario?: string }>>({});
  // Compensaciones extras por empleado (prefijos [COMPENSACIÓN] o [VACACIONES]) — se pagan en cualquier quincena.
  const [extraCompensationsByEmployee, setExtraCompensationsByEmployee] = useState<Record<string, number>>({});
  // Bonus exclusion dialog state
  const [bonusExclusionDialog, setBonusExclusionDialog] = useState<{ open: boolean; employeeId: string; payrollId: string; type: 'puntualidad' | 'productividad'; amount: number; initialPct?: number; initialComment?: string } | null>(null);
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [bulkProcessing, setBulkProcessing] = useState(false);

  // Los filtros viven en la URL: sobreviven a recargas y se pueden compartir.
  const updateUrlParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === '' || value === 'all') next.delete(key);
      else next.set(key, value);
    });
    setSearchParams(next, { replace: true });
  };

  const handleBranchChange = (value: string) => {
    setSelectedBranch(value);
    updateUrlParams({ branch: value });
  };

  const handleEmployeeChange = (value: string) => {
    setSelectedEmployeeId(value);
    updateUrlParams({ employee: value });
  };

  const handlePaymentFilterChange = (value: 'all' | 'pending' | 'paid') => {
    setPaymentFilter(value);
    updateUrlParams({ payment: value });
  };

  useEffect(() => {
    loadViewMode();

    // Leer filtros desde la URL (sin borrarlos: son la fuente de verdad)
    const periodParam = searchParams.get('period');
    const branchParam = searchParams.get('branch');
    const employeeParam = searchParams.get('employee');
    const paymentParam = searchParams.get('payment');

    const period = periodParam || getCurrentPeriod();
    setCurrentPeriod(period);

    if (branchParam) {
      setSelectedBranch(branchParam);
    }
    if (employeeParam) {
      setSelectedEmployeeId(employeeParam);
    }
    if (paymentParam === 'pending' || paymentParam === 'paid') {
      setPaymentFilter(paymentParam);
    }

    loadPayroll(period);
  }, []);

  const loadViewMode = async () => {
    if (searchParams.get('view') === 'excel') { setViewMode('excel'); return; }
    try {
      const { data, error } = await supabase
        .from('configuraciones')
        .select('valor')
        .eq('clave', 'payroll_view_mode')
        .maybeSingle();

      if (data && !error) {
        setViewMode(data.valor as 'table' | 'cards' | 'compact' | 'excel');
      }
    } catch (error) {
      console.error('Error loading view mode:', error);
    }
  };

  const getCurrentPeriod = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const day = now.getDate();
    const period = day <= 15 ? 1 : 2;
    return `${year}-${String(month).padStart(2, '0')}-Q${period}`;
  };

  const parsePeriod = (period: string) => {
    if (!period) {
      return { year: new Date().getFullYear(), month: new Date().getMonth() + 1, quincena: 1 };
    }
    const [year, month, q] = period.split('-');
    return {
      year: parseInt(year) || new Date().getFullYear(),
      month: parseInt(month) || 1,
      quincena: parseInt(q?.replace('Q', '') || '1'),
    };
  };

  const formatPeriod = (year: number, month: number, quincena: number) => {
    return `${year}-${String(month).padStart(2, '0')}-Q${quincena}`;
  };

  const navigatePeriod = (direction: 'prev' | 'next') => {
    const { year, month, quincena } = parsePeriod(currentPeriod);

    let newYear = year;
    let newMonth = month;
    let newQuincena = quincena;

    if (direction === 'next') {
      if (quincena === 1) {
        newQuincena = 2;
      } else {
        newQuincena = 1;
        newMonth += 1;
        if (newMonth > 12) {
          newMonth = 1;
          newYear += 1;
        }
      }
    } else {
      if (quincena === 2) {
        newQuincena = 1;
      } else {
        newQuincena = 2;
        newMonth -= 1;
        if (newMonth < 1) {
          newMonth = 12;
          newYear -= 1;
        }
      }
    }

    const newPeriod = formatPeriod(newYear, newMonth, newQuincena);
    setCurrentPeriod(newPeriod);
    updateUrlParams({ period: newPeriod });
    loadPayroll(newPeriod);
  };

  // Quincena de diciembre que lleva el aguinaldo: Q1 desde 2026 (Q2 solo en periodos anteriores a 2026).
  const isAguinaldoQuincena = (period: string) => isAguinaldoPeriod(period);

  const isLastQuincenaOfMonth = (period: string) => {
    const { quincena } = parsePeriod(period);
    return quincena === 2;
  };

  const formatPeriodDisplay = (period: string) => {
    const { year, month, quincena } = parsePeriod(period);
    const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return `${monthNames[month - 1]} ${year} - ${quincena === 1 ? 'Primera' : 'Segunda'} Quincena`;
  };

  // Calcula si el aguinaldo es proporcional y los detalles
  const getAguinaldoInfo = (item: PayrollItem) => {
    const { year } = parsePeriod(currentPeriod);
    const fechaIngreso = parseISO(item.employees.fecha_ingreso);
    const yearStart = startOfYear(new Date(year, 0, 1));
    const yearEnd = new Date(year, 11, 31);

    // Si ingresó antes del año actual, tiene aguinaldo completo
    const startedBeforeYear = fechaIngreso <= yearStart;

    // Calcular días trabajados en el año
    const effectiveStart = startedBeforeYear ? yearStart : fechaIngreso;
    const diasTrabajados = differenceInDays(yearEnd, effectiveStart) + 1;

    // Aguinaldo completo = 15 días de salario
    const salarioDiario = item.employees.salario_mensual / 30;
    const aguinaldoCompleto = Math.round(salarioDiario * 15);

    // Es proporcional si ingresó este año
    const esProporcional = !startedBeforeYear;

    return {
      esProporcional,
      fechaIngreso: format(fechaIngreso, "d 'de' MMMM yyyy", { locale: es }),
      diasTrabajados,
      aguinaldoCompleto,
      porcentaje: Math.round((diasTrabajados / 365) * 100)
    };
  };

  const hasBankingData = (employees: PayrollItem['employees']) => {
    return !!(employees.tarjeta || employees.cuenta_bancaria);
  };

  const getBankingDetails = (employees: PayrollItem['employees']) => {
    const details: string[] = [];
    if (employees.tarjeta) details.push(`Tarjeta: ${employees.tarjeta}`);
    if (employees.cuenta_bancaria) details.push(`CLABE: ${employees.cuenta_bancaria}`);
    return details;
  };

  const parseDateSafe = (dateStr: string) => {
    const [year, month, day] = dateStr.split('-').map(Number);
    return new Date(year, month - 1, day);
  };

  const getProportionalMonthlyBonus = (fullAmount: number | null | undefined, fechaIngreso: string, period: string) => {
    const amount = Number(fullAmount) || 0;
    if (!amount || !fechaIngreso) return 0;

    const { year, month } = parsePeriod(period);
    const monthStart = new Date(year, month - 1, 1);
    const monthEnd = new Date(year, month, 0);
    const hireDate = parseDateSafe(fechaIngreso);

    if (hireDate > monthEnd) return 0;
    if (hireDate < monthStart) return amount;

    const effectiveStart = hireDate > monthStart ? hireDate : monthStart;
    const daysWorkedInMonth = Math.ceil((monthEnd.getTime() - effectiveStart.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    return Math.round((amount / 30) * daysWorkedInMonth);
  };

  const getPayrollBaseBonuses = (item: PayrollItem) => {
    const { quincena } = parsePeriod(item.periodo);
    if (quincena !== 2) return { puntualidad: 0, productividad: 0 };

    return {
      puntualidad: getProportionalMonthlyBonus(item.employees.bono_puntualidad, item.employees.fecha_ingreso, item.periodo),
      productividad: getProportionalMonthlyBonus(item.employees.bono_productividad, item.employees.fecha_ingreso, item.periodo),
    };
  };

  // Total mostrado (evita montos “pegados” si total_pagar quedó desactualizado)
  const getCalculatedTotal = (item: PayrollItem) => {
    const base = Number(item.salario_quincenal_calculado) || 0;
    const bonos = Number(item.bonos) || 0;
    const descuentos = Number(item.descuentos) || 0;
    const adelantos = Number(item.adelantos) || 0;
    const aguinaldo = isAguinaldoQuincena(item.periodo) ? (item.pagado ? Number(item.aguinaldo || 0) : pendingAguinaldo(item)) : 0;

    // Subtract excluded bonuses in Q2
    const { quincena } = parsePeriod(item.periodo);
    const excluded = excludedBonuses[item.employee_id];
    let bonosExcluidos = 0;
    if (quincena === 2 && excluded) {
      const baseBonuses = getPayrollBaseBonuses(item);
      if (!excluded.puntualidad) {
        const pct = excluded.puntualidadPct ?? 100;
        bonosExcluidos += Math.round((baseBonuses.puntualidad * pct) / 100);
      }
      if (!excluded.productividad) {
        const pct = excluded.productividadPct ?? 100;
        bonosExcluidos += Math.round((baseBonuses.productividad * pct) / 100);
      }
    }

    // Nota: las compensaciones extras ([COMPENSACIÓN]/[VACACIONES]) ya están sumadas en la columna `bonos`.
    return base + bonos - bonosExcluidos - descuentos - adelantos + aguinaldo;
  };

  // Calcula el número de quincena desde la fecha de ingreso del empleado
  const calcularNumeroQuincena = (fechaIngreso: string): number => {
    const ingreso = parseISO(fechaIngreso);
    const ahora = new Date();

    // Calcular meses completos desde fecha de ingreso
    const yearsDiff = ahora.getFullYear() - ingreso.getFullYear();
    const monthsDiff = ahora.getMonth() - ingreso.getMonth();
    const totalMonths = yearsDiff * 12 + monthsDiff;

    // Cada mes tiene 2 quincenas
    let quincenas = totalMonths * 2;

    // Ajustar según el día del mes de ingreso vs día actual
    const diaIngreso = ingreso.getDate();
    const diaActual = ahora.getDate();

    // Si ingresó en primera quincena (día 1-15)
    if (diaIngreso <= 15) {
      // Sumar 1 si estamos en segunda quincena del mes actual
      if (diaActual > 15) {
        quincenas += 2;
      } else {
        quincenas += 1;
      }
    } else {
      // Ingresó en segunda quincena (día 16-31)
      if (diaActual > 15) {
        quincenas += 1;
      }
      // Si estamos en primera quincena, no sumamos nada adicional
    }

    return Math.max(1, quincenas);
  };

  const loadPayroll = async (period: string) => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('payroll')
        .select(`
          *,
          employees (
            nombre,
            apellido,
            puesto,
            sucursal,
            fecha_ingreso,
            salario_mensual,
            tarjeta,
            cuenta_bancaria,
            banco,
            banco_tarjeta,
            activo,
            rfc,
            bono_puntualidad,
            bono_productividad,
            asistencia_requerida,
            tipo_contratacion,
            fecha_fin_contrato
          )
        `)
        .eq('periodo', period)
        .order('employees(nombre)');

      if (error) throw error;

      // Filtrar solo empleados activos
      const activePayrollItems = (data || []).filter(
        (item: any) => item.employees?.activo === true
      );

      // Sincronizar adelantos/descuentos pendientes para que la tarjeta muestre
      // lo mismo que el pop-up "Revisar y Pagar". La pantalla se pinta de inmediato
      // con los valores ya calculados; las escrituras a la BD van en segundo plano
      // y NO bloquean la carga (las correcciones normales las hace
      // update-payroll-after-change al cambiar novedades/asistencias).
      let syncedItems = activePayrollItems;
      if (activePayrollItems.length > 0) {
        try {
          const empIds = activePayrollItems.map((it: any) => it.employee_id);
          const minStartSync = activePayrollItems.reduce((m: string, it: any) => it.fecha_inicio < m ? it.fecha_inicio : m, activePayrollItems[0].fecha_inicio);
          const maxEndSync = activePayrollItems.reduce((m: string, it: any) => it.fecha_fin > m ? it.fecha_fin : m, activePayrollItems[0].fecha_fin);

          // Nómina en curso: la fuente de verdad son TODAS las novedades del periodo
          // (igual que update-payroll-after-change), sin depender del flag "aplicado".
          const [advAll, dedAll, linkedDev] = await Promise.all([
            supabase.from('advances').select('id, employee_id, monto, fecha').in('employee_id', empIds).or("metodo_entrega.is.null,metodo_entrega.neq.efectivo").gte('fecha', minStartSync).lte('fecha', maxEndSync),
            supabase.from('deductions').select('employee_id, monto, fecha').in('employee_id', empIds).gte('fecha', minStartSync).lte('fecha', maxEndSync),
            supabase.from('deductions').select('advance_id').in('employee_id', empIds).not('advance_id', 'is', null),
          ]);
          const excludedAdv = new Set((linkedDev.data || []).map((d: any) => d.advance_id));
          const advRows = (advAll.data || []).filter((a: any) => !excludedAdv.has(a.id));

          // Indexar por empleado para no recorrer toda la lista por cada quincena
          const indexByEmployee = (rows: any[]) => {
            const map = new Map<string, any[]>();
            (rows || []).forEach((r) => {
              const list = map.get(r.employee_id);
              if (list) list.push(r);
              else map.set(r.employee_id, [r]);
            });
            return map;
          };
          const advByEmp = indexByEmployee(advRows);
          const dedByEmp = indexByEmployee(dedAll.data || []);

          const sumIn = (byEmp: Map<string, any[]>, item: any) =>
            (byEmp.get(item.employee_id) || [])
              .filter(r => r.fecha >= item.fecha_inicio && r.fecha <= item.fecha_fin)
              .reduce((s, r) => s + Number(r.monto || 0), 0);

          const updates: any[] = [];
          syncedItems = activePayrollItems.map((item: any) => {
            if (item.pagado) return item;
            const adelantosPend = sumIn(advByEmp, item);
            const descuentosPend = sumIn(dedByEmp, item);
            const oldAdel = Number(item.adelantos) || 0;
            const oldDesc = Number(item.descuentos) || 0;
            const needsSync =
              Math.round(oldAdel) !== Math.round(adelantosPend) ||
              Math.round(oldDesc) !== Math.round(descuentosPend);
            if (!needsSync) return item;
            // Ajustar por diferencia para conservar bonos, exclusiones y compensaciones
            const nuevoTotal = Math.round(Number(item.total_pagar) + oldAdel + oldDesc - adelantosPend - descuentosPend);

            updates.push({ id: item.id, adelantos: adelantosPend, descuentos: descuentosPend, total_pagar: nuevoTotal });
            return { ...item, adelantos: adelantosPend, descuentos: descuentosPend, total_pagar: nuevoTotal };
          });

          // Escrituras en segundo plano: no bloquean la carga de la página.
          if (updates.length > 0) {
            void Promise.all(
              updates.map(u =>
                supabase.from('payroll').update({ adelantos: u.adelantos, descuentos: u.descuentos, total_pagar: u.total_pagar }).eq('id', u.id)
              )
            ).catch((bgErr) => console.error('Error en sincronización de nómina en segundo plano:', bgErr));
          }
        } catch (syncErr) {
          console.error('Error sincronizando novedades de nómina:', syncErr);
        }
      }

      setPayrollItems(syncedItems);

      // Restore excluded bonuses state from DB
      const restored: Record<string, { puntualidad: boolean; productividad: boolean; puntualidadPct?: number; productividadPct?: number; puntualidadComentario?: string; productividadComentario?: string }> = {};
      activePayrollItems.forEach((item: any) => {
        if (item.bono_puntualidad_excluido || item.bono_productividad_excluido) {
          restored[item.employee_id] = {
            puntualidad: !item.bono_puntualidad_excluido,
            productividad: !item.bono_productividad_excluido,
            puntualidadPct: item.bono_puntualidad_descuento_pct ?? 100,
            productividadPct: item.bono_productividad_descuento_pct ?? 100,
            puntualidadComentario: item.bono_puntualidad_comentario || undefined,
            productividadComentario: item.bono_productividad_comentario || undefined,
          };
        }
      });
      setExcludedBonuses(restored);

      // Cargar compensaciones extras ([COMPENSACIÓN] / [VACACIONES]) por empleado para este periodo
      if (activePayrollItems.length > 0) {
        const minStart = activePayrollItems.reduce((m: string, it: any) => it.fecha_inicio < m ? it.fecha_inicio : m, activePayrollItems[0].fecha_inicio);
        const maxEnd = activePayrollItems.reduce((m: string, it: any) => it.fecha_fin > m ? it.fecha_fin : m, activePayrollItems[0].fecha_fin);
        const employeeIds = activePayrollItems.map((it: any) => it.employee_id);
        const { data: extraData } = await supabase
          .from('bonuses')
          .select('employee_id, monto, fecha')
          .in('employee_id', employeeIds)
          .gte('fecha', minStart)
          .lte('fecha', maxEnd)
          .or('concepto.ilike.[COMPENSACIÓN]%,concepto.ilike.[VACACIONES]%');
        const sumByEmp: Record<string, number> = {};
        const itemByEmp = new Map(activePayrollItems.map((it: any) => [it.employee_id, it]));
        (extraData || []).forEach((b: any) => {
          // Sólo sumar si la fecha cae dentro del periodo del empleado correspondiente
          const item = itemByEmp.get(b.employee_id);
          if (!item) return;
          if (b.fecha >= item.fecha_inicio && b.fecha <= item.fecha_fin) {
            sumByEmp[b.employee_id] = (sumByEmp[b.employee_id] || 0) + Number(b.monto);
          }
        });
        setExtraCompensationsByEmployee(sumByEmp);
      } else {
        setExtraCompensationsByEmployee({});
      }
    } catch (error) {
      console.error('Error loading payroll:', error);
      toast.error('Error al cargar la nómina');
    } finally {
      setLoading(false);
    }
  };


  const openPaymentConfirmation = async (payroll: PayrollItem) => {
    setSelectedPayroll(payroll);
    setProcessingPayment(payroll.id);

    try {
      // Obtener adelantos, descuentos, compensaciones extras, incidencias y vacaciones del período
      const [advancesRes, deductionsRes, bonusesRes, absencesRes, lateRes, vacationsRes] = await Promise.all([
        supabase
          .from('advances')
          .select('*')
          .eq('employee_id', payroll.employee_id)
          .or("metodo_entrega.is.null,metodo_entrega.neq.efectivo")
          .gte('fecha', payroll.fecha_inicio)
          .lte('fecha', payroll.fecha_fin),
        supabase
          .from('deductions')
          .select('*')
          .eq('employee_id', payroll.employee_id)
          .gte('fecha', payroll.fecha_inicio)
          .lte('fecha', payroll.fecha_fin),
        supabase
          .from('bonuses')
          .select('*')
          .eq('employee_id', payroll.employee_id)
          .gte('fecha', payroll.fecha_inicio)
          .lte('fecha', payroll.fecha_fin)
          .or('concepto.ilike.[COMPENSACIÓN]%,concepto.ilike.[VACACIONES]%'),
        supabase
          .from('attendance_records')
          .select('recorded_at')
          .eq('employee_id', payroll.employee_id)
          .eq('type', 'ausencia')
          .gte('recorded_at', `${payroll.fecha_inicio}T00:00:00`)
          .lte('recorded_at', `${payroll.fecha_fin}T23:59:59`),
        supabase
          .from('attendance_records')
          .select('recorded_at, employees(hora_entrada)')
          .eq('employee_id', payroll.employee_id)
          .eq('type', 'entrada')
          .eq('is_late', true)
          .gte('recorded_at', `${payroll.fecha_inicio}T00:00:00`)
          .lte('recorded_at', `${payroll.fecha_fin}T23:59:59`),
        supabase
          .from('vacations')
          .select('fecha_inicio, fecha_fin')
          .eq('employee_id', payroll.employee_id)
          .eq('estado', 'aprobado')
          .lte('fecha_inicio', payroll.fecha_fin)
          .gte('fecha_fin', payroll.fecha_inicio),
      ]);

      if (advancesRes.error) throw advancesRes.error;
      if (deductionsRes.error) throw deductionsRes.error;
      if (bonusesRes.error) throw bonusesRes.error;

      // Build attendance incidents
      const salarioDiario = payroll.employees.salario_mensual / 30;
      const attendanceIncidents: { fecha: string; tipo: 'ausencia' | 'retardo'; detalle?: string; montoDescontado?: number }[] = [];

      const periodStart = parseISO(`${payroll.fecha_inicio}T12:00:00`);
      const periodEnd = parseISO(`${payroll.fecha_fin}T12:00:00`);
      const fechaIngreso = payroll.employees.fecha_ingreso
        ? parseISO(`${payroll.employees.fecha_ingreso}T12:00:00`)
        : null;
      const effectiveStart = fechaIngreso && fechaIngreso > periodStart ? fechaIngreso : periodStart;
      const msPerDay = 1000 * 60 * 60 * 24;
      const diasEsperadosContrato = effectiveStart > periodEnd
        ? 0
        : Math.round((periodEnd.getTime() - effectiveStart.getTime()) / msPerDay) + 1;
      const salarioEsperadoContrato = Math.round(salarioDiario * diasEsperadosContrato);
      const nominaCubrioContrato = (Number(payroll.dias_trabajados) || 0) >= diasEsperadosContrato
        || (diasEsperadosContrato > 0 && Math.round(Number(payroll.salario_quincenal_calculado) || 0) >= salarioEsperadoContrato);

      if (!nominaCubrioContrato) {
        (absencesRes.data || []).forEach((r: any) => {
          const d = new Date(r.recorded_at);
          const dateStr = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
          attendanceIncidents.push({
            fecha: dateStr,
            tipo: 'ausencia',
            detalle: 'Sin registro de entrada',
            montoDescontado: Math.round(salarioDiario),
          });
        });
      }

      (lateRes.data || []).forEach((r: any) => {
        const d = new Date(r.recorded_at);
        const dateStr = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
        const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        const horaEntrada = (r as any).employees?.hora_entrada ? String((r as any).employees.hora_entrada).substring(0, 5) : '';
        attendanceIncidents.push({
          fecha: dateStr,
          tipo: 'retardo',
          detalle: horaEntrada ? `Horario: ${horaEntrada}, Llegó: ${timeStr}` : `Llegó: ${timeStr}`,
        });
      });

      // Obtener emails de usuarios que registraron las novedades
      const allItems = [
        ...(advancesRes.data || []),
        ...(deductionsRes.data || []),
        ...(bonusesRes.data || []),
      ];
      const uniqueUserIds = [...new Set(allItems.map(item => item.created_by).filter(Boolean))];

      const userEmails: Record<string, string> = {};
      if (uniqueUserIds.length > 0) {
        const emailPromises = uniqueUserIds.map(async (userId) => {
          const { data } = await supabase.rpc('get_user_email', { _user_id: userId });
          return { userId, email: data || 'Usuario desconocido' };
        });
        const results = await Promise.all(emailPromises);
        results.forEach(({ userId, email }) => {
          if (userId) userEmails[userId] = email;
        });
      }

      // Agregar email a cada registro
      const addEmail = (items: any[]) => items.map(item => ({
        ...item,
        created_by_email: item.created_by ? userEmails[item.created_by] : null
      }));

      // Calcular días de vacaciones que caen dentro del periodo de la nómina
      const periodStartStr = payroll.fecha_inicio;
      const periodEndStr = payroll.fecha_fin;
      let diasVacacionesEnPeriodo = 0;
      (vacationsRes.data || []).forEach((v: any) => {
        // Intersección de [v.fecha_inicio, v.fecha_fin] con [periodStartStr, periodEndStr]
        const startStr = v.fecha_inicio > periodStartStr ? v.fecha_inicio : periodStartStr;
        const endStr = v.fecha_fin < periodEndStr ? v.fecha_fin : periodEndStr;
        if (startStr <= endStr) {
          const start = parseISO(`${startStr}T12:00:00`);
          const end = parseISO(`${endStr}T12:00:00`);
          const dias = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
          diasVacacionesEnPeriodo += dias;
        }
      });

      // Recalcular adelantos/descuentos pendientes (excluyendo los ya aplicados en otra quincena)
      const adelantosPendientes = (advancesRes.data || []).reduce((sum: number, a: any) => sum + Number(a.monto || 0), 0);
      const descuentosPendientes = (deductionsRes.data || []).reduce((sum: number, d: any) => sum + Number(d.monto || 0), 0);

      const needsSync =
        Math.round(Number(payroll.adelantos) || 0) !== Math.round(adelantosPendientes) ||
        Math.round(Number(payroll.descuentos) || 0) !== Math.round(descuentosPendientes);

      if (needsSync) {
        const nuevoTotal =
          Number(payroll.salario_quincenal_calculado) +
          Number(payroll.bonos) -
          descuentosPendientes -
          adelantosPendientes +
          (isAguinaldoQuincena(payroll.periodo) ? pendingAguinaldo(payroll) : 0);

        await supabase
          .from('payroll')
          .update({
            adelantos: adelantosPendientes,
            descuentos: descuentosPendientes,
            total_pagar: nuevoTotal,
          })
          .eq('id', payroll.id);

        // Refrescar el objeto seleccionado y la lista local
        const updated = { ...payroll, adelantos: adelantosPendientes, descuentos: descuentosPendientes, total_pagar: nuevoTotal };
        setSelectedPayroll(updated);
        setPayrollItems(prev => prev.map(it => it.id === payroll.id ? { ...it, adelantos: adelantosPendientes, descuentos: descuentosPendientes, total_pagar: nuevoTotal } : it));
      }

      setPayrollDetails({
        advances: addEmail(advancesRes.data || []),
        deductions: addEmail(deductionsRes.data || []),
        compensationExtras: addEmail(bonusesRes.data || []),
        attendanceIncidents,
        diasVacaciones: diasVacacionesEnPeriodo,
      });

      setConfirmDialogOpen(true);
    } catch (error) {
      console.error('Error loading payroll details:', error);
      toast.error('Error al cargar detalles del pago');
    } finally {
      setProcessingPayment(null);
    }
  };

  // Auto-inactivar empleados temporales tras el pago de su última nómina cubierta
  const maybeDeactivateTemporal = async (item: any) => {
    try {
      const emp = item?.employees;
      if (!emp || emp.tipo_contratacion !== 'temporal' || !emp.fecha_fin_contrato) return;
      const fechaFinContrato = new Date(emp.fecha_fin_contrato + 'T12:00:00');
      const fechaFinPeriodo = new Date(item.fecha_fin + 'T12:00:00');
      // Si la quincena pagada cubre o supera la fecha fin del contrato, inactivar
      if (fechaFinContrato <= fechaFinPeriodo && emp.activo !== false) {
        const { error } = await supabase
          .from('employees')
          .update({ activo: false })
          .eq('id', item.employee_id);
        if (!error) {
          toast.info(`${emp.nombre} ${emp.apellido || ''} marcado como inactivo (contrato temporal finalizado)`);
        }
      }
    } catch (e) {
      console.error('maybeDeactivateTemporal error:', e);
    }
  };

  const markAsPaid = async (aguinaldoAmount?: number) => {
    if (!selectedPayroll) return;

    setProcessingPayment(selectedPayroll.id);
    try {
      // Obtener el usuario actual
      const { data: { user }, error: userError } = await supabase.auth.getUser();

      if (userError || !user) {
        console.error('Error getting user:', userError);
        toast.error('No se pudo identificar el usuario');
        setProcessingPayment(null);
        return;
      }

      // Calculate excluded bonuses (partial percentages)
      const excluded = excludedBonuses[selectedPayroll.employee_id];
      let bonosExcluidos = 0;
      const { quincena } = parsePeriod(selectedPayroll.periodo);
      if (quincena === 2 && excluded) {
        const baseBonuses = getPayrollBaseBonuses(selectedPayroll);
        if (!excluded.puntualidad) {
          const pct = excluded.puntualidadPct ?? 100;
          bonosExcluidos += Math.round((baseBonuses.puntualidad * pct) / 100);
        }
        if (!excluded.productividad) {
          const pct = excluded.productividadPct ?? 100;
          bonosExcluidos += Math.round((baseBonuses.productividad * pct) / 100);
        }
      }

      const adjustedBonos = Number(selectedPayroll.bonos) - bonosExcluidos;

      const updateData: any = {
        pagado: true,
        fecha_pago: new Date().toISOString().split('T')[0],
        pagado_por: user.id,
        bonos: adjustedBonos,
        total_pagar: Number(selectedPayroll.salario_quincenal_calculado) + adjustedBonos - Number(selectedPayroll.descuentos) - Number(selectedPayroll.adelantos),
      };

      // Si es la quincena del aguinaldo y hay aguinaldo, también marcarlo como pagado
      if (isAguinaldoQuincena(currentPeriod) && aguinaldoAmount !== undefined && !selectedPayroll.aguinaldo_pagado) {
        updateData.aguinaldo = aguinaldoAmount;
        updateData.aguinaldo_pagado = true;
        updateData.aguinaldo_fecha_pago = new Date().toISOString().split('T')[0];
        updateData.aguinaldo_pagado_por = user.id;
        updateData.total_pagar = Number(selectedPayroll.salario_quincenal_calculado) +
          adjustedBonos +
          aguinaldoAmount -
          Number(selectedPayroll.descuentos) -
          Number(selectedPayroll.adelantos);
      }

      const { error } = await supabase
        .from('payroll')
        .update(updateData)
        .eq('id', selectedPayroll.id);

      if (error) throw error;

      // Mark advances and deductions as applied for this payroll period
      // Query directly from DB to ensure we catch all items (not relying on cached state)
      const [advQ, dedQ, compQ] = await Promise.all([
        supabase.from('advances').select('id')
          .eq('employee_id', selectedPayroll.employee_id)
          .or("metodo_entrega.is.null,metodo_entrega.neq.efectivo")
          .gte('fecha', selectedPayroll.fecha_inicio)
          .lte('fecha', selectedPayroll.fecha_fin),
        supabase.from('deductions').select('id')
          .eq('employee_id', selectedPayroll.employee_id)
          .eq('aplicado', false)
          .gte('fecha', selectedPayroll.fecha_inicio)
          .lte('fecha', selectedPayroll.fecha_fin),
        supabase.from('bonuses').select('id')
          .eq('employee_id', selectedPayroll.employee_id)
          .eq('aplicado', false)
          .gte('fecha', selectedPayroll.fecha_inicio)
          .lte('fecha', selectedPayroll.fecha_fin)
          .ilike('concepto', '[COMPENSACIÓN]%'),
      ]);

      const advanceIds = (advQ.data || []).map(a => a.id);
      const deductionIds = (dedQ.data || []).map(d => d.id);
      const compensationIds = (compQ.data || []).map(c => c.id);

      if (advanceIds.length > 0) {
        await supabase.from('advances').update({ aplicado_en_quincena: true }).in('id', advanceIds);
      }
      if (deductionIds.length > 0) {
        await supabase.from('deductions').update({ aplicado: true }).in('id', deductionIds);
      }
      if (compensationIds.length > 0) {
        await supabase.from('bonuses').update({ aplicado: true }).in('id', compensationIds);
      }

      // Auto-inactivar empleados temporales si esta era su última quincena cubierta
      await maybeDeactivateTemporal(selectedPayroll);

      toast.success('Pago registrado correctamente');

      // Cerrar diálogo ANTES de recargar datos
      setConfirmDialogOpen(false);
      setSelectedPayroll(null);
      setProcessingPayment(null);

      // Recargar datos de forma segura
      await loadPayroll(currentPeriod);
    } catch (error) {
      console.error('Error marking as paid:', error);
      toast.error('Error al registrar el pago');
      setProcessingPayment(null);
      setSelectedPayroll(null);
      setConfirmDialogOpen(false);
    }
  };

  // `target` permite pagar desde la tarjeta de aguinaldos sin abrir la confirmación de la quincena.
  const payAguinaldoOnly = async (aguinaldoAmount: number, target?: PayrollItem) => {
    const payroll = target ?? selectedPayroll;
    if (!payroll) return;

    setProcessingPayment(payroll.id);
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();

      if (userError || !user) {
        console.error('Error getting user:', userError);
        toast.error('No se pudo identificar el usuario');
        setProcessingPayment(null);
        return;
      }

      const { error } = await supabase
        .from('payroll')
        .update({
          aguinaldo: aguinaldoAmount,
          aguinaldo_pagado: true,
          aguinaldo_fecha_pago: new Date().toISOString().split('T')[0],
          aguinaldo_pagado_por: user.id,
          // Actualizar total restando el aguinaldo ya pagado
          total_pagar: Number(payroll.total_pagar) - aguinaldoAmount
        })
        .eq('id', payroll.id);

      if (error) throw error;

      toast.success('Aguinaldo pagado correctamente');

      setConfirmDialogOpen(false);
      setSelectedPayroll(null);
      setProcessingPayment(null);

      await loadPayroll(currentPeriod);
    } catch (error) {
      console.error('Error paying aguinaldo:', error);
      toast.error('Error al registrar el pago del aguinaldo');
      setProcessingPayment(null);
      setSelectedPayroll(null);
      setConfirmDialogOpen(false);
    }
  };

  const markBulkAsPaid = async (payrollIds: string[]) => {
    if (payrollIds.length === 0) return;
    setBulkProcessing(true);
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        toast.error('No se pudo identificar el usuario');
        return;
      }

      const today = new Date().toISOString().split('T')[0];
      const itemsToPay = payrollItems.filter(p => payrollIds.includes(p.id) && !p.pagado);
      let success = 0;
      let failed = 0;

      // Procesar en lotes paralelos (concurrencia acotada) en vez de uno por uno:
      // mismo resultado, mucho menos tiempo total con muchos empleados.
      const BATCH_SIZE = 5;
      const payOne = async (item: typeof itemsToPay[number]) => {
        // Compute excluded bonuses (Q2 only) — same logic as markAsPaid
        const excluded = excludedBonuses[item.employee_id];
        const { quincena } = parsePeriod(item.periodo);
        let bonosExcluidos = 0;
        if (quincena === 2 && excluded) {
          const baseBonuses = getPayrollBaseBonuses(item);
          if (!excluded.puntualidad) {
            const pct = excluded.puntualidadPct ?? 100;
            bonosExcluidos += Math.round((baseBonuses.puntualidad * pct) / 100);
          }
          if (!excluded.productividad) {
            const pct = excluded.productividadPct ?? 100;
            bonosExcluidos += Math.round((baseBonuses.productividad * pct) / 100);
          }
        }
        const adjustedBonos = Number(item.bonos) - bonosExcluidos;
        const totalPagar = Number(item.salario_quincenal_calculado) + adjustedBonos
          - Number(item.descuentos) - Number(item.adelantos);

        const { error: upErr } = await supabase
          .from('payroll')
          .update({
            pagado: true,
            fecha_pago: today,
            pagado_por: user.id,
            bonos: adjustedBonos,
            total_pagar: totalPagar,
          })
          .eq('id', item.id);
        if (upErr) throw upErr;

        // Mark related advances/deductions/compensations as applied
        const [advQ, dedQ, compQ] = await Promise.all([
          supabase.from('advances').select('id')
            .eq('employee_id', item.employee_id)
            .or("metodo_entrega.is.null,metodo_entrega.neq.efectivo")
            .gte('fecha', item.fecha_inicio)
            .lte('fecha', item.fecha_fin),
          supabase.from('deductions').select('id')
            .eq('employee_id', item.employee_id)
            .eq('aplicado', false)
            .gte('fecha', item.fecha_inicio)
            .lte('fecha', item.fecha_fin),
          supabase.from('bonuses').select('id')
            .eq('employee_id', item.employee_id)
            .eq('aplicado', false)
            .gte('fecha', item.fecha_inicio)
            .lte('fecha', item.fecha_fin)
            .ilike('concepto', '[COMPENSACIÓN]%'),
        ]);
        const advanceIds = (advQ.data || []).map(a => a.id);
        const deductionIds = (dedQ.data || []).map(d => d.id);
        const compensationIds = (compQ.data || []).map(c => c.id);
        await Promise.all([
          advanceIds.length > 0
            ? supabase.from('advances').update({ aplicado_en_quincena: true }).in('id', advanceIds)
            : Promise.resolve(),
          deductionIds.length > 0
            ? supabase.from('deductions').update({ aplicado: true }).in('id', deductionIds)
            : Promise.resolve(),
          compensationIds.length > 0
            ? supabase.from('bonuses').update({ aplicado: true }).in('id', compensationIds)
            : Promise.resolve(),
        ]);
        await maybeDeactivateTemporal(item);
      };

      for (let i = 0; i < itemsToPay.length; i += BATCH_SIZE) {
        const batch = itemsToPay.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(batch.map(payOne));
        results.forEach((result, idx) => {
          if (result.status === 'fulfilled') {
            success++;
          } else {
            console.error('Error paying payroll', batch[idx].id, result.reason);
            failed++;
          }
        });
      }

      if (success > 0) {
        toast.success(`${success} nómina(s) marcada(s) como pagada(s)${failed > 0 ? ` — ${failed} fallaron` : ''}`);
      } else if (failed > 0) {
        toast.error(`No se pudo registrar ningún pago (${failed} errores)`);
      }
      await loadPayroll(currentPeriod);
    } finally {
      setBulkProcessing(false);
    }
  };

  const filteredPayrollItems = payrollItems
    .filter(item => selectedBranch === 'all' || item.employees.sucursal === selectedBranch)
    .filter(item => selectedEmployeeId === 'all' || item.employee_id === selectedEmployeeId)
    .filter(item => {
      if (paymentFilter === 'pending') return !item.pagado;
      if (paymentFilter === 'paid') return item.pagado;
      return true;
    });

  const employeeOptions: EmployeeOption[] = Array.from(
    new Map(payrollItems.map(item => [
      item.employee_id,
      {
        id: item.employee_id,
        nombre: item.employees.nombre,
        apellido: item.employees.apellido,
      }
    ])).values()
  ).sort((a, b) => a.nombre.localeCompare(b.nombre));

  const branches = Array.from(new Set(payrollItems.map(item => item.employees.sucursal))).sort();

  // Total bruto del período (todos los empleados)
  const totalToPay = filteredPayrollItems.reduce(
    (sum, item) => sum + getCalculatedTotal(item),
    0
  );
  // Total pendiente por pagar (excluye los ya pagados) — usa total_pagar de la BD
  // para mantener consistencia con el Dashboard y reflejar el monto real persistido.
  const totalPendingToPay = filteredPayrollItems.reduce(
    (sum, item) => sum + (item.pagado ? 0 : Number(item.total_pagar || 0)),
    0
  );

  const totalAguinaldoPendiente = isAguinaldoQuincena(currentPeriod)
    ? filteredPayrollItems.reduce((sum, item) =>
        sum + (item.aguinaldo_pagado ? 0 : Number(item.aguinaldo || 0)), 0)
    : 0;

  const exportToExcel = async () => {
    const { default: ExcelJS } = await import('exceljs');
    const workbook = new ExcelJS.Workbook();

    const worksheet = workbook.addWorksheet('Nómina');

    // Define columns with headers
    worksheet.columns = [
      { header: 'Nombre', key: 'nombre', width: 20 },
      { header: 'Apellido', key: 'apellido', width: 25 },
      { header: 'Monto a Cobrar', key: 'monto', width: 18 },
      { header: 'Banco', key: 'banco', width: 20 },
      { header: 'Nro. de Cuenta', key: 'cuenta', width: 25 },
      { header: 'Estado', key: 'estado', width: 12 },
    ];

    // Apply styles to header row: bold, centered, light gray background
    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle' };
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' }, // Light gray
      };
    });

    // Agrupar por sucursal
    const empleadosPorSucursal = new Map<string, PayrollItem[]>();
    filteredPayrollItems.forEach((item) => {
      const sucursal = item.employees.sucursal || 'SIN SUCURSAL';
      const list = empleadosPorSucursal.get(sucursal) ?? [];
      list.push(item);
      empleadosPorSucursal.set(sucursal, list);
    });

    const sucursalesOrdenadas = Array.from(empleadosPorSucursal.keys()).sort((a, b) =>
      a.localeCompare(b, 'es', { sensitivity: 'base' })
    );

    let granTotal = 0;

    // Add data rows (por sucursal)
    sucursalesOrdenadas.forEach((sucursal, idx) => {
      const items = empleadosPorSucursal.get(sucursal) ?? [];

      // Ordenar empleados dentro de la sucursal
      items.sort((a, b) => {
        const an = `${a.employees.nombre} ${a.employees.apellido ?? ''}`.trim();
        const bn = `${b.employees.nombre} ${b.employees.apellido ?? ''}`.trim();
        return an.localeCompare(bn, 'es', { sensitivity: 'base' });
      });

      // Separador visual entre sucursales
      if (idx > 0) worksheet.addRow({});

      // Fila título de sucursal
      const branchTitleRow = worksheet.addRow({
        nombre: `SUCURSAL: ${sucursal}`,
        apellido: '',
        monto: null,
        banco: '',
        cuenta: '',
        estado: '',
      });
      branchTitleRow.font = { bold: true };
      branchTitleRow.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF3F3F3' },
        };
      });

      let totalSucursal = 0;

      items.forEach((item) => {
        const monto = getCalculatedTotal(item) || 0;
        totalSucursal += monto;

        worksheet.addRow({
          nombre: item.employees.nombre,
          apellido: item.employees.apellido || '',
          monto,
          banco: item.employees.cuenta_bancaria
            ? (item.employees.banco || '')
            : (item.employees.banco_tarjeta || ''),
          cuenta: item.employees.cuenta_bancaria || item.employees.tarjeta || '',
          estado: '', // Dejar vacío para llenar manualmente después de imprimir
        });
      });

      granTotal += totalSucursal;

      // Fila de total por sucursal
      const totalRow = worksheet.addRow({
        nombre: `TOTAL ${sucursal.toUpperCase()}`,
        apellido: '',
        monto: totalSucursal,
        banco: '',
        cuenta: '',
        estado: '',
      });
      totalRow.font = { bold: true };
      totalRow.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFD9EAD3' },
        };
      });
    });

    // Gran total
    worksheet.addRow({});
    const granTotalRow = worksheet.addRow({
      nombre: 'GRAN TOTAL',
      apellido: '',
      monto: granTotal,
      banco: '',
      cuenta: '',
      estado: '',
    });
    granTotalRow.font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
    granTotalRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF4472C4' },
      };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    });

    // Formato de moneda para la columna monto
    const montoCol = worksheet.getColumn('monto');
    montoCol.numFmt = '"$"#,##0.00';

    // Apply borders to all cells
    const borderStyle: Partial<ExcelJSType.Borders> = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } },
    };

    worksheet.eachRow((row) => {
      row.eachCell((cell) => {
        cell.border = borderStyle;
      });
    });

    // Generate file and download
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const fileName = `Nomina_${currentPeriod}.xlsx`;
    link.download = fileName;
    link.click();
    window.URL.revokeObjectURL(url);
    toast.success(`Archivo ${fileName} descargado`);
  };

  const paymentProgress = paymentProgressCounts(filteredPayrollItems);

  if (loading) return <PageSkeleton rows={10} />;

  return (
    <div className="min-w-0 space-y-6 pb-6">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <PageHeader title={<>Quincena a pagar</>} belowTitle={<div className="mt-2 flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            className="h-11 w-11 shrink-0"
            onClick={() => navigatePeriod('prev')}
            aria-label="Quincena anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <p className="min-w-0 flex-1 text-center text-sm text-muted-foreground lg:min-w-[200px] lg:flex-none lg:text-base">
            {formatPeriodDisplay(currentPeriod)}
          </p>
          <Button
            variant="outline"
            size="icon"
            className="h-11 w-11 shrink-0"
            onClick={() => navigatePeriod('next')}
            aria-label="Quincena siguiente"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>} />

        <PayrollToolbar
          branches={branches}
          employees={employeeOptions}
          selectedBranch={selectedBranch}
          selectedEmployeeId={selectedEmployeeId}
          paymentFilter={paymentFilter}
          viewMode={viewMode}
          visibleCount={filteredPayrollItems.length}
          totalCount={payrollItems.length}
          pendingCount={paymentProgress.pending}
          onBranchChange={handleBranchChange}
          onEmployeeChange={handleEmployeeChange}
          onPaymentFilterChange={handlePaymentFilterChange}
          onViewModeChange={setViewMode}
          onBulkPayment={() => setBulkDialogOpen(true)}
          onPrintReceipts={async () => {
            // Reconstruye novedades + incidencias de asistencia del periodo
            const { novedadesMap, incidentsMap } = await buildReceiptMaps(filteredPayrollItems, currentPeriod);
            // Aportaciones patronales: bloque informativo; si la lectura falla, el recibo sale sin él.
            const contributionsMap = await fetchEmployerContributions(currentPeriod).catch(() => ({}));
            printPayrollReceipts(
              filteredPayrollItems,
              getCalculatedTotal,
              formatPeriodDisplay(currentPeriod),
              logoClaroUrl(),
              excludedBonuses,
              novedadesMap,
              incidentsMap,
              undefined,
              contributionsMap
            );
          }}
          onExportExcel={exportToExcel}
        />
      </div>

      {payrollItems.length > 0 && (
        <section aria-label="Resumen de pagos" className="rounded-xl border border-border bg-card p-4 shadow-elev-sm lg:p-5">
          <div className="grid gap-4 lg:grid-cols-2 lg:items-center lg:gap-8">
            <div className="min-w-0">
              <div className="mb-1 flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <DollarSign className="h-4 w-4 shrink-0 text-primary" />
                <span>{filteredPayrollItems.some(p => p.pagado) ? 'Por pagar del período' : 'Nómina del período'}</span>
              </div>
              <p className="break-words text-3xl font-bold tabular-nums text-foreground lg:text-4xl">
                ${totalPendingToPay.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </p>
              <p data-payment-summary className="mt-1 text-sm text-muted-foreground tabular-nums">
                {paymentProgress.pending ? `Faltan $${totalPendingToPay.toLocaleString('es-MX', { maximumFractionDigits: 0 })} entre ${paymentProgress.pending} empleados` : 'Quincena pagada por completo'}
              </p>
            </div>

            <div className="min-w-0 lg:border-l lg:border-border lg:pl-8">
              <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                <span className="text-muted-foreground">{paymentProgress.paid} de {paymentProgress.total} empleados pagados</span>
                <span className="font-semibold tabular-nums text-primary">{paymentProgress.percent.toFixed(0)}%</span>
              </div>
              <PayrollProgress percent={paymentProgress.percent} label="Progreso de pagos del período visible" />
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                <span><strong className="font-semibold text-foreground tabular-nums">{paymentProgress.pending}</strong> pendientes</span>
                <span><strong className="font-semibold text-foreground tabular-nums">{paymentProgress.total}</strong> empleados</span>
                {isAguinaldoQuincena(currentPeriod) && totalAguinaldoPendiente > 0 && (
                  <span>Aguinaldo pendiente: <strong className="font-semibold tabular-nums text-warm">${totalAguinaldoPendiente.toLocaleString('es-MX')}</strong></span>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {isAguinaldoQuincena(currentPeriod) && (
        <AguinaldoCard
          items={filteredPayrollItems}
          processingId={processingPayment}
          onPay={(item) => payAguinaldoOnly(Number(item.aguinaldo), item)}
        />
      )}

      {viewMode === 'table' && filteredPayrollItems.length > 0 && (
        <Card className="hidden lg:block rounded-xl shadow-elev-sm">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empleado</TableHead>
                  <TableHead>Puesto</TableHead>
                  <TableHead>Sucursal</TableHead>
                  <TableHead className="text-right">Quincena Base</TableHead>
                  <TableHead className="text-right">Bonos</TableHead>
                  <TableHead className="text-right">Descuentos</TableHead>
                  <TableHead className="text-right">Adelantos</TableHead>
                  {isAguinaldoQuincena(currentPeriod) && (
                    <TableHead className="text-right">Aguinaldo</TableHead>
                  )}
                  <TableHead className="text-right">Prima Vac.</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-center">Estado</TableHead>
                  <TableHead className="text-center">Acción</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPayrollItems.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <span>{item.employees.nombre} {item.employees.apellido}</span>
                        <ResponsiveTooltip
                          side="top"
                          content={
                            hasBankingData(item.employees) ? (
                              <div className="text-xs space-y-0.5">
                                {getBankingDetails(item.employees).map((detail, i) => (
                                  <p key={i}>{detail}</p>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs">Sin datos bancarios</p>
                            )
                          }
                        >
                          <CreditCard className={`h-3.5 w-3.5 cursor-help ${hasBankingData(item.employees) ? 'text-primary' : 'text-muted-foreground/40'}`} />
                        </ResponsiveTooltip>
                      </div>
                    </TableCell>
                    <TableCell>{item.employees.puesto}</TableCell>
                    <TableCell>{item.employees.sucursal}</TableCell>
                    <TableCell className="text-right">
                      ${Number(item.salario_quincenal_calculado).toLocaleString('es-MX')}
                    </TableCell>
                    <TableCell className="text-right text-primary">
                      {Number(item.bonos) > 0 ? `+$${Number(item.bonos).toLocaleString('es-MX')}` : '-'}
                    </TableCell>
                    <TableCell className="text-right text-destructive">
                      {Number(item.descuentos) > 0 ? `-$${Number(item.descuentos).toLocaleString('es-MX')}` : '-'}
                    </TableCell>
                    <TableCell className="text-right text-warm">
                      {Number(item.adelantos) > 0 ? `-$${Number(item.adelantos).toLocaleString('es-MX')}` : '-'}
                    </TableCell>
                    {isAguinaldoQuincena(currentPeriod) && (
                      <TableCell className="text-right text-warm">
                        {Number(item.aguinaldo) > 0 ? (() => {
                          const aguinaldoInfo = getAguinaldoInfo(item);
                          return (
                            <ResponsiveTooltip
                              side="left"
                              className="max-w-xs"
                              content={
                                aguinaldoInfo.esProporcional ? (
                                  <div className="space-y-1 text-xs">
                                    <p className="font-semibold">Aguinaldo proporcional</p>
                                    <p>Ingreso: {aguinaldoInfo.fechaIngreso}</p>
                                    <p>Días trabajados: {aguinaldoInfo.diasTrabajados} días ({aguinaldoInfo.porcentaje}% del año)</p>
                                    <p>Aguinaldo completo sería: ${aguinaldoInfo.aguinaldoCompleto.toLocaleString('es-MX')}</p>
                                  </div>
                                ) : (
                                  <p className="text-xs">Aguinaldo completo (15 días)</p>
                                )
                              }
                            >
                              <span className="flex items-center justify-end gap-1 cursor-help">
                                +${Number(item.aguinaldo).toLocaleString('es-MX')}
                                {aguinaldoInfo.esProporcional && (
                                  <Info className="h-3 w-3 text-warm" />
                                )}
                                {item.aguinaldo_pagado && (
                                  <CheckCircle className="h-3 w-3 text-primary" />
                                )}
                              </span>
                            </ResponsiveTooltip>
                          );
                        })() : '-'}
                      </TableCell>
                    )}
                    <TableCell className="text-right font-bold text-primary">
                      ${getCalculatedTotal(item).toLocaleString('es-MX')}
                    </TableCell>
                    <TableCell className="text-center">
                      {item.pagado ? (
                        <PaidMark />
                      ) : (
                        <Badge variant="secondary">Pendiente</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      {!item.pagado && (
                        <Button
                          onClick={() => openPaymentConfirmation(item)}
                          disabled={processingPayment === item.id}
                          size="sm"
                          className="min-h-11 admin-touch"
                        >
                          {processingPayment === item.id ? 'Cargando...' : 'Pagar'}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {viewMode !== 'excel' && (
        <div className={viewMode === 'cards' ? 'grid gap-3 lg:grid-cols-2 xl:grid-cols-3' : 'grid gap-3 lg:hidden'}>
          {filteredPayrollItems.length === 0 ? (
            <Card className="shadow-elev-sm md:col-span-2 xl:col-span-3 rounded-xl">
              <EmptyState icon={Calendar} text={<>
                  No hay nómina generada para este período
                </>} />
            </Card>
          ) : (
            filteredPayrollItems.map((item) => (
            <PayrollResponsiveCard key={item.id}
              name={`${item.employees.nombre} ${item.employees.apellido}`}
              position={item.employees.puesto}
              amount={getCalculatedTotal(item)}
              paid={item.pagado}
              paymentButton={<Button onClick={() => openPaymentConfirmation(item)} disabled={processingPayment === item.id} size="sm" className="min-h-11 admin-touch">{processingPayment === item.id ? 'Cargando...' : 'Pagar'}</Button>}
            >
              <div className="hidden h-2 bg-gradient-to-r from-primary to-primary/60 lg:block" />
              <CardHeader className="hidden pb-3 lg:flex">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <User className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <CardTitle className="text-base leading-tight line-clamp-2 min-h-[2.5rem]">
                        {item.employees.nombre} {item.employees.apellido}
                      </CardTitle>
                      <div className="flex flex-col gap-1 mt-2">
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Briefcase className="h-3 w-3 flex-shrink-0" />
                          <span className="line-clamp-1">{item.employees.puesto}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Building2 className="h-3 w-3 flex-shrink-0" />
                          <span className="line-clamp-1">{item.employees.sucursal}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs mt-1">
                          <Calendar className="h-3 w-3 flex-shrink-0 text-primary" />
                          <span className="text-primary font-medium">
                            Quincena Nro. {calcularNumeroQuincena(item.employees.fecha_ingreso)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  {item.pagado && (
                    <PaidMark />
                  )}
                </div>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col px-3 pb-2 pt-0 lg:p-6 lg:pt-0">
                <p data-payroll-context className="border-t border-border/60 pb-1 pt-3 text-xs text-muted-foreground lg:hidden">
                  {item.employees.sucursal} · Quincena Nro. {calcularNumeroQuincena(item.employees.fecha_ingreso)}
                </p>
                <div className="flex-1 lg:mb-4 lg:space-y-2">
                  <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border/60 py-2 lg:min-h-0 lg:gap-0 lg:border-b-0 lg:rounded-lg lg:p-2.5 lg:bg-muted/30">
                    <div className="flex items-center gap-2">
                      <DollarSign className="hidden h-4 w-4 text-muted-foreground lg:block" />
                      <span className="text-sm text-foreground lg:text-muted-foreground">Quincena Base</span>
                    </div>
                    <span className="font-semibold text-sm tabular-nums lg:normal-nums">
                      ${Number(item.salario_quincenal_calculado).toLocaleString('es-MX')}
                    </span>
                  </div>

                  {isLastQuincenaOfMonth(currentPeriod) && (Number(item.employees.bono_puntualidad) > 0 || Number(item.employees.bono_productividad) > 0) && (
                      <div className="lg:space-y-1">
                        {Number(item.employees.bono_puntualidad) > 0 && (() => {
                          const isChecked = excludedBonuses[item.employee_id]?.puntualidad ?? true;
                          const pct = excludedBonuses[item.employee_id]?.puntualidadPct ?? 100;
                          const comentario = excludedBonuses[item.employee_id]?.puntualidadComentario;
                          const bonoBase = getPayrollBaseBonuses(item).puntualidad;
                          if (bonoBase <= 0) return null;
                          const descuento = !isChecked ? Math.round((bonoBase * pct) / 100) : 0;
                          return (
                            <div className={`border-b border-border/60 lg:border-b-0 lg:rounded-lg ${isChecked ? 'lg:bg-primary/10' : 'lg:bg-warm/10'}`}>
                              <label className={`flex min-h-11 items-center justify-between gap-3 py-1 lg:min-h-0 lg:gap-0 lg:px-2 lg:py-1.5 ${!item.pagado ? 'cursor-pointer' : ''}`}>
                                <div className="flex min-w-0 items-center gap-2.5 lg:gap-1.5">
                                  <Checkbox
                                    checked={isChecked}
                                    disabled={item.pagado}
                                    onCheckedChange={async (checked) => {
                                      if (!checked) {
                                        setBonusExclusionDialog({ open: true, employeeId: item.employee_id, payrollId: item.id, type: 'puntualidad', amount: bonoBase });
                                      } else {
                                        setExcludedBonuses(prev => ({
                                          ...prev,
                                          [item.employee_id]: {
                                            ...prev[item.employee_id],
                                            puntualidad: true,
                                            puntualidadPct: 100,
                                            puntualidadComentario: undefined,
                                          }
                                        }));
                                        const { error } = await supabase.from('payroll').update({ bono_puntualidad_excluido: false, bono_puntualidad_descuento_pct: 100, bono_puntualidad_comentario: null, bono_puntualidad_override_manual: true }).eq('id', item.id);
                                        if (error) {
                                          toast.error('No se pudo forzar el pago del bono');
                                          return;
                                        }
                                        // Refrescar item local para que total_pagar y flags persistan tras refresh
                                        setPayrollItems(prev => prev.map(p => p.id === item.id ? { ...p, bono_puntualidad_excluido: false, bono_puntualidad_descuento_pct: 100, bono_puntualidad_comentario: null, bono_puntualidad_override_manual: true } : p));
                                        toast.success('Bono de puntualidad forzado a pagar');
                                      }
                                    }}

                                    className="h-3.5 w-3.5 border-primary/30 data-[state=checked]:bg-primary data-[state=checked]:border-primary/30 admin-checkbox"
                                  />
                                  <span className={`text-sm leading-tight lg:text-xs ${isChecked ? 'text-foreground lg:text-primary' : 'text-muted-foreground line-through lg:text-warm'}`}>
                                    B. Puntualidad
                                  </span>
                                  {!isChecked && pct < 100 && (
                                    <span className="text-[10px] text-warm">({pct}%)</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 flex-shrink-0 ml-1">
                                  {!isChecked && !item.pagado && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setBonusExclusionDialog({ open: true, employeeId: item.employee_id, payrollId: item.id, type: 'puntualidad', amount: bonoBase, initialPct: pct, initialComment: comentario });
                                      }}
                                      className="flex h-11 w-11 items-center justify-center rounded hover:bg-warm/10 transition-colors motion-reduce:transition-none lg:h-5 lg:w-5"
                                      title="Editar descuento"
                                    >
                                      <Pencil className="h-3 w-3 text-warm" />
                                    </button>
                                  )}
                                  <span className={`font-semibold text-sm lg:text-xs tabular-nums lg:normal-nums ${isChecked ? 'text-foreground lg:text-primary' : 'text-destructive lg:text-warm'}`}>
                                    {isChecked ? '+' : '−'}${(isChecked ? bonoBase : descuento).toLocaleString('es-MX')}
                                  </span>
                                </div>
                              </label>
                              {!isChecked && comentario && (
                                <div className="-mt-0.5 pb-1.5 lg:px-2">
                                  <p className="text-[10px] text-warm italic leading-tight pl-5">
                                    💬 {comentario}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        {Number(item.employees.bono_productividad) > 0 && (() => {
                          const isChecked = excludedBonuses[item.employee_id]?.productividad ?? true;
                          const pct = excludedBonuses[item.employee_id]?.productividadPct ?? 100;
                          const comentario = excludedBonuses[item.employee_id]?.productividadComentario;
                          const bonoBase = getPayrollBaseBonuses(item).productividad;
                          if (bonoBase <= 0) return null;
                          const descuento = !isChecked ? Math.round((bonoBase * pct) / 100) : 0;
                          return (
                            <div className={`border-b border-border/60 lg:border-b-0 lg:rounded-lg ${isChecked ? 'lg:bg-primary/10' : 'lg:bg-warm/10'}`}>
                              <label className={`flex min-h-11 items-center justify-between gap-3 py-1 lg:min-h-0 lg:gap-0 lg:px-2 lg:py-1.5 ${!item.pagado ? 'cursor-pointer' : ''}`}>
                                <div className="flex min-w-0 items-center gap-2.5 lg:gap-1.5">
                                  <Checkbox
                                    checked={isChecked}
                                    disabled={item.pagado}
                                    onCheckedChange={async (checked) => {
                                      if (!checked) {
                                        setBonusExclusionDialog({ open: true, employeeId: item.employee_id, payrollId: item.id, type: 'productividad', amount: bonoBase });
                                      } else {
                                        setExcludedBonuses(prev => ({
                                          ...prev,
                                          [item.employee_id]: {
                                            ...prev[item.employee_id],
                                            productividad: true,
                                            productividadPct: 100,
                                            productividadComentario: undefined,
                                          }
                                        }));
                                        const { error } = await supabase.from('payroll').update({ bono_productividad_excluido: false, bono_productividad_descuento_pct: 100, bono_productividad_comentario: null, bono_productividad_override_manual: true }).eq('id', item.id);
                                        if (error) {
                                          toast.error('No se pudo forzar el pago del bono');
                                          return;
                                        }
                                        setPayrollItems(prev => prev.map(p => p.id === item.id ? { ...p, bono_productividad_excluido: false, bono_productividad_descuento_pct: 100, bono_productividad_comentario: null, bono_productividad_override_manual: true } : p));
                                        toast.success('Bono de productividad forzado a pagar');
                                      }
                                    }}

                                    className="h-3.5 w-3.5 border-primary/30 data-[state=checked]:bg-primary data-[state=checked]:border-primary/30 admin-checkbox"
                                  />
                                  <span className={`text-sm leading-tight lg:text-xs ${isChecked ? 'text-foreground lg:text-primary' : 'text-muted-foreground line-through lg:text-warm'}`}>
                                    B. Productividad
                                  </span>
                                  {!isChecked && pct < 100 && (
                                    <span className="text-[10px] text-warm">({pct}%)</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 flex-shrink-0 ml-1">
                                  {!isChecked && !item.pagado && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setBonusExclusionDialog({ open: true, employeeId: item.employee_id, payrollId: item.id, type: 'productividad', amount: bonoBase, initialPct: pct, initialComment: comentario });
                                      }}
                                      className="flex h-11 w-11 items-center justify-center rounded hover:bg-warm/10 transition-colors motion-reduce:transition-none lg:h-5 lg:w-5"
                                      title="Editar descuento"
                                    >
                                      <Pencil className="h-3 w-3 text-warm" />
                                    </button>
                                  )}
                                  <span className={`font-semibold text-sm lg:text-xs tabular-nums lg:normal-nums ${isChecked ? 'text-foreground lg:text-primary' : 'text-destructive lg:text-warm'}`}>
                                    {isChecked ? '+' : '−'}${(isChecked ? bonoBase : descuento).toLocaleString('es-MX')}
                                  </span>
                                </div>
                              </label>
                              {!isChecked && comentario && (
                                <div className="-mt-0.5 pb-1.5 lg:px-2">
                                  <p className="text-[10px] text-warm italic leading-tight pl-5">
                                    💬 {comentario}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                  )}

                  {Number(item.bonos) > 0 && !isLastQuincenaOfMonth(currentPeriod) && (
                    <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border/60 py-2 lg:min-h-0 lg:gap-0 lg:border-b-0 lg:rounded-lg lg:px-2 lg:py-1.5 lg:bg-primary/10">
                      <div className="flex items-center gap-1.5">
                        <TrendingUp className="hidden h-3.5 w-3.5 text-primary lg:block" />
                        <span className="text-sm text-foreground lg:text-xs lg:text-primary">Bonos</span>
                      </div>
                      <span className="font-semibold text-sm text-foreground lg:text-xs lg:text-primary tabular-nums lg:normal-nums">
                        +${Number(item.bonos).toLocaleString('es-MX')}
                      </span>
                    </div>
                  )}

                  {Number(item.descuentos) > 0 && (
                    <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border/60 py-2 lg:min-h-0 lg:gap-0 lg:border-b-0 lg:rounded-lg lg:p-2.5 lg:bg-destructive/10">
                      <div className="flex items-center gap-2">
                        <TrendingDown className="hidden h-4 w-4 text-destructive lg:block" />
                        <span className="text-sm text-foreground lg:text-destructive">Descuentos</span>
                      </div>
                      <span className="font-semibold text-sm text-destructive tabular-nums lg:normal-nums">
                        −${Number(item.descuentos).toLocaleString('es-MX')}
                      </span>
                    </div>
                  )}

                  {Number(item.adelantos) > 0 && (
                    <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border/60 py-2 lg:min-h-0 lg:gap-0 lg:border-b-0 lg:rounded-lg lg:p-2.5 lg:bg-warm/10">
                      <div className="flex items-center gap-2">
                        <Minus className="hidden h-4 w-4 text-warm lg:block" />
                        <span className="text-sm text-foreground lg:text-warm">Adelantos</span>
                      </div>
                      <span className="font-semibold text-sm text-destructive lg:text-warm tabular-nums lg:normal-nums">
                        −${Number(item.adelantos).toLocaleString('es-MX')}
                      </span>
                    </div>
                  )}

                  {isAguinaldoQuincena(currentPeriod) && Number(item.aguinaldo) > 0 && (() => {
                    const aguinaldoInfo = getAguinaldoInfo(item);
                    return (
                      <ResponsiveTooltip
                        side="top"
                        className="max-w-xs"
                        content={
                          aguinaldoInfo.esProporcional ? (
                            <div className="space-y-1 text-xs">
                              <p className="font-semibold">Aguinaldo proporcional</p>
                              <p>Ingreso: {aguinaldoInfo.fechaIngreso}</p>
                              <p>Días trabajados: {aguinaldoInfo.diasTrabajados} días ({aguinaldoInfo.porcentaje}% del año)</p>
                              <p>Aguinaldo completo sería: ${aguinaldoInfo.aguinaldoCompleto.toLocaleString('es-MX')}</p>
                            </div>
                          ) : (
                            <p className="text-xs">Aguinaldo completo (15 días de salario)</p>
                          )
                        }
                      >
                        <div className="cursor-help border-b border-border/60 py-2 lg:border-b-0 lg:rounded-lg lg:bg-warm/10 lg:p-2.5">
                          <div className="flex min-h-7 items-center justify-between gap-3 lg:min-h-0 lg:gap-0">
                            <div className="flex items-center gap-2">
                              <Gift className="hidden h-4 w-4 text-warm flex-shrink-0 lg:block" />
                              <span className="text-sm text-foreground lg:text-warm">Aguinaldo</span>
                            </div>
                            <span className="font-semibold text-sm text-foreground lg:text-warm tabular-nums lg:normal-nums">
                              +${Number(item.aguinaldo).toLocaleString('es-MX')}
                            </span>
                          </div>
                          {(aguinaldoInfo.esProporcional || item.aguinaldo_pagado) && (
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {aguinaldoInfo.esProporcional && (
                                <Badge variant="outline" className="text-xs bg-warm/10 text-warm border-warm/30">
                                  Proporcional
                                </Badge>
                              )}
                              {item.aguinaldo_pagado && (
                                <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/30">
                                  Pagado
                                </Badge>
                              )}
                            </div>
                          )}
                        </div>
                      </ResponsiveTooltip>
                    );
                  })()}

                </div>

                <div data-payroll-card-total className="mt-auto hidden border-t pt-3 lg:block">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-medium text-muted-foreground">Total a Pagar</span>
                    <span className="text-xl font-bold text-primary">
                      ${getCalculatedTotal(item).toLocaleString('es-MX')}
                    </span>
                  </div>

                  {!item.pagado && (
                    <Button
                      onClick={() => openPaymentConfirmation(item)}
                      disabled={processingPayment === item.id}
                      className="min-h-11 w-full whitespace-normal text-xs lg:text-sm h-auto py-2 admin-touch"
                      size="sm"
                    >
                      <CheckCircle className="mr-1.5 h-4 w-4 flex-shrink-0" />
                      {processingPayment === item.id ? 'Cargando...' : 'Revisar y Pagar'}
                    </Button>
                  )}
                </div>
              </CardContent>
            </PayrollResponsiveCard>
          ))
          )}
        </div>
      )}

      {viewMode === 'compact' && (
        <div className="hidden space-y-2 lg:block">
          {filteredPayrollItems.length === 0 ? (
            <Card className="rounded-xl shadow-elev-sm">
              <EmptyState icon={Calendar} text={<>
                  No hay nómina generada para este período
                </>} />
            </Card>
          ) : (
            filteredPayrollItems.map((item) => (
              <Card key={item.id} className="hover:bg-muted/50 transition-colors rounded-xl shadow-elev-sm">
                <CardContent className="py-3 px-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                        <User className="h-4 w-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm truncate">
                          {item.employees.nombre} {item.employees.apellido}
                        </p>
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground truncate">
                          <span>{item.employees.puesto} • {item.employees.sucursal}</span>
                          <ResponsiveTooltip
                            side="top"
                            content={
                              hasBankingData(item.employees) ? (
                                <div className="text-xs space-y-0.5">
                                  {getBankingDetails(item.employees).map((detail, i) => (
                                    <p key={i}>{detail}</p>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs">Sin datos bancarios</p>
                              )
                            }
                          >
                            <CreditCard className={`h-3 w-3 flex-shrink-0 cursor-help ${hasBankingData(item.employees) ? 'text-primary' : 'text-muted-foreground/40'}`} />
                          </ResponsiveTooltip>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="font-bold text-primary">
                          ${getCalculatedTotal(item).toLocaleString('es-MX')}
                        </p>
                        {(Number(item.bonos) > 0 || Number(item.descuentos) > 0 || Number(item.adelantos) > 0 || (isAguinaldoQuincena(currentPeriod) && Number(item.aguinaldo) > 0)) && (
                          <p className="text-xs text-muted-foreground">
                            {Number(item.bonos) > 0 && <span className="text-primary">+{Number(item.bonos).toLocaleString('es-MX')} </span>}
                            {Number(item.descuentos) > 0 && <span className="text-destructive">-{Number(item.descuentos).toLocaleString('es-MX')} </span>}
                            {Number(item.adelantos) > 0 && <span className="text-warm">-{Number(item.adelantos).toLocaleString('es-MX')} </span>}
                            {isAguinaldoQuincena(currentPeriod) && Number(item.aguinaldo) > 0 && (() => {
                              const aguinaldoInfo = getAguinaldoInfo(item);
                              return (
                                <ResponsiveTooltip
                                  side="top"
                                  className="max-w-xs"
                                  content={
                                    aguinaldoInfo.esProporcional ? (
                                      <div className="space-y-1 text-xs">
                                        <p className="font-semibold">Aguinaldo proporcional</p>
                                        <p>Ingreso: {aguinaldoInfo.fechaIngreso}</p>
                                        <p>Días: {aguinaldoInfo.diasTrabajados} ({aguinaldoInfo.porcentaje}%)</p>
                                      </div>
                                    ) : (
                                      <p className="text-xs">Aguinaldo completo</p>
                                    )
                                  }
                                >
                                  <span className="text-warm cursor-help inline-flex items-center gap-0.5">
                                    +{Number(item.aguinaldo).toLocaleString('es-MX')}
                                    {aguinaldoInfo.esProporcional && <Info className="h-2.5 w-2.5" />}
                                    {item.aguinaldo_pagado && ' ✓'}
                                  </span>
                                </ResponsiveTooltip>
                              );
                            })()}
                          </p>
                        )}
                      </div>
                      {item.pagado ? (
                        <PaidMark />
                      ) : (
                        <Button
                          onClick={() => openPaymentConfirmation(item)}
                          disabled={processingPayment === item.id}
                          size="sm"
                          className="min-h-11 flex-shrink-0 admin-touch"
                        >
                          {processingPayment === item.id ? 'Cargando...' : 'Pagar'}
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Vista Excel - Estilo spreadsheet */}
      {viewMode === 'excel' && (
        <Card className="shadow-elev-sm rounded-xl">
          <CardHeader className="pb-3">
            <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <CardTitle className="flex items-center gap-2 break-words text-base">
                  <FileSpreadsheet className="h-5 w-5" />
                  Nómina - {formatPeriodDisplay(currentPeriod)}
                </CardTitle>
                <CardDescription>
                  {filteredPayrollItems.length} empleados • Total: ${totalToPay.toLocaleString('es-MX')}
                </CardDescription>
              </div>
              <Button onClick={exportToExcel} variant="outline" size="sm" className="gap-2 admin-touch">
                <Download className="h-4 w-4" />
                Descargar Excel
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="font-bold">Nombre</TableHead>
                    <TableHead className="font-bold">Apellido</TableHead>
                    <TableHead className="font-bold text-right">Monto a Cobrar</TableHead>
                    <TableHead className="font-bold">Banco</TableHead>
                    <TableHead className="font-bold">Nro. de Cuenta</TableHead>
                    <TableHead className="font-bold text-center">Acción</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPayrollItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                        No hay nómina generada para este período
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredPayrollItems.map((item) => (
                      <TableRow key={item.id} className={item.pagado ? 'bg-primary/10' : ''}>
                        <TableCell className="font-medium">{item.employees.nombre}</TableCell>
                        <TableCell>{item.employees.apellido || '-'}</TableCell>
                        <TableCell className="text-right font-semibold text-primary">
                          ${getCalculatedTotal(item).toLocaleString('es-MX')}
                        </TableCell>
                        <TableCell>
                          {item.employees.cuenta_bancaria
                            ? item.employees.banco
                            : item.employees.banco_tarjeta || '-'}
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {item.employees.cuenta_bancaria || item.employees.tarjeta || '-'}
                        </TableCell>
                        <TableCell className="text-center">
                          {item.pagado ? (
                            <PaidMark />
                          ) : (
                            <Button
                              onClick={() => openPaymentConfirmation(item)}
                              disabled={processingPayment === item.id}
                              size="sm"
                              className="min-h-11 admin-touch"
                            >
                              {processingPayment === item.id ? 'Cargando...' : 'Pagar'}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <BulkPaymentDialog
        open={bulkDialogOpen}
        onOpenChange={(o) => !bulkProcessing && setBulkDialogOpen(o)}
        items={filteredPayrollItems}
        selectedBranch={selectedBranch}
        periodLabel={currentPeriod}
        onConfirm={markBulkAsPaid}
      />

      <PaymentConfirmationDialog
        open={confirmDialogOpen}
        onOpenChange={setConfirmDialogOpen}
        onConfirm={markAsPaid}
        employeeName={
          selectedPayroll
            ? `${selectedPayroll.employees.nombre} ${selectedPayroll.employees.apellido}`
            : ''
        }
        totalAmount={selectedPayroll ? getCalculatedTotal(selectedPayroll) : 0}
        advances={payrollDetails.advances}
        deductions={payrollDetails.deductions}
        compensationExtras={payrollDetails.compensationExtras}
        loading={processingPayment === selectedPayroll?.id}
        aguinaldo={selectedPayroll?.aguinaldo || 0}
        aguinaldoPagado={selectedPayroll?.aguinaldo_pagado || false}
        showAguinaldo={isAguinaldoQuincena(currentPeriod)}
        onPayAguinaldoOnly={payAguinaldoOnly}
        excludedBonuses={selectedPayroll ? (() => {
          const exc = excludedBonuses[selectedPayroll.employee_id];
          const puntIncluded = exc?.puntualidad ?? true;
          const prodIncluded = exc?.productividad ?? true;
          const baseBonuses = getPayrollBaseBonuses(selectedPayroll);
          return {
            puntualidad: puntIncluded,
            productividad: prodIncluded,
            montoPuntualidad: !puntIncluded ? Math.round((baseBonuses.puntualidad * (exc?.puntualidadPct ?? 100)) / 100) : 0,
            montoProductividad: !prodIncluded ? Math.round((baseBonuses.productividad * (exc?.productividadPct ?? 100)) / 100) : 0,
            pctPuntualidad: exc?.puntualidadPct ?? 100,
            pctProductividad: exc?.productividadPct ?? 100,
            comentarioPuntualidad: exc?.puntualidadComentario,
            comentarioProductividad: exc?.productividadComentario,
          };
        })() : undefined}
        salaryBreakdown={selectedPayroll ? (() => {
          // Calcular días esperados respetando fecha de ingreso del empleado
          const periodStart = parseISO(`${selectedPayroll.fecha_inicio}T12:00:00`);
          const periodEnd = parseISO(`${selectedPayroll.fecha_fin}T12:00:00`);
          const fechaIngreso = selectedPayroll.employees.fecha_ingreso
            ? parseISO(`${selectedPayroll.employees.fecha_ingreso}T12:00:00`)
            : null;
          const effectiveStart = fechaIngreso && fechaIngreso > periodStart ? fechaIngreso : periodStart;
          // Días esperados = días desde effectiveStart hasta periodEnd (inclusive)
          const msPerDay = 1000 * 60 * 60 * 24;
          const diasEsperadosReales = effectiveStart > periodEnd
            ? 0
            : Math.round((periodEnd.getTime() - effectiveStart.getTime()) / msPerDay) + 1;
          return {
            salarioQuincenal: Number(selectedPayroll.salario_quincenal_calculado),
            bonoPuntualidad: getPayrollBaseBonuses(selectedPayroll).puntualidad,
            bonoProductividad: getPayrollBaseBonuses(selectedPayroll).productividad,
            isQ2: currentPeriod.endsWith('-Q2'),
            diasTrabajados: selectedPayroll.dias_trabajados,
            diasEsperados: diasEsperadosReales,
            salarioDiario: Math.round(Number(selectedPayroll.employees.salario_mensual) / 30),
            salarioMensual: Number(selectedPayroll.employees.salario_mensual),
            diasVacaciones: payrollDetails.diasVacaciones,
            comentarios: selectedPayroll.comentarios,
          };
        })() : undefined}
        attendanceIncidents={payrollDetails.attendanceIncidents}
      />

      {bonusExclusionDialog && (
        <BonusExclusionDialog
          open={bonusExclusionDialog.open}
          onOpenChange={(v) => { if (!v) setBonusExclusionDialog(null); }}
          bonusType={bonusExclusionDialog.type}
          bonusAmount={bonusExclusionDialog.amount}
          initialPercentage={bonusExclusionDialog.initialPct}
          initialComment={bonusExclusionDialog.initialComment}
          onConfirm={async (percentage, comment) => {
            const { employeeId, payrollId, type } = bonusExclusionDialog;
            setExcludedBonuses(prev => ({
              ...prev,
              [employeeId]: {
                ...prev[employeeId],
                puntualidad: type === 'puntualidad' ? false : (prev[employeeId]?.puntualidad ?? true),
                productividad: type === 'productividad' ? false : (prev[employeeId]?.productividad ?? true),
                ...(type === 'puntualidad' ? { puntualidadPct: percentage, puntualidadComentario: comment || undefined } : {}),
                ...(type === 'productividad' ? { productividadPct: percentage, productividadComentario: comment || undefined } : {}),
              }
            }));
            const updateData: any = {};
            if (type === 'puntualidad') {
              updateData.bono_puntualidad_excluido = true;
              updateData.bono_puntualidad_descuento_pct = percentage;
              updateData.bono_puntualidad_comentario = comment || null;
              updateData.bono_puntualidad_override_manual = true;
            } else {
              updateData.bono_productividad_excluido = true;
              updateData.bono_productividad_descuento_pct = percentage;
              updateData.bono_productividad_comentario = comment || null;
              updateData.bono_productividad_override_manual = true;
            }
            await supabase.from('payroll').update(updateData).eq('id', payrollId);
            setBonusExclusionDialog(null);
            toast.success(`Descuento de ${percentage}% aplicado al bono`);
          }}
          onCancel={() => setBonusExclusionDialog(null)}
        />
      )}
    </div>
  );
};

export default Payroll;
