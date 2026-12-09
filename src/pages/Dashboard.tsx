import InstallAppButton from '@/components/InstallAppButton';
import PrimerosPasos from '@/components/dashboard/PrimerosPasos';
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { SCREEN_QUERY } from '@/lib/queryKeys';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Sparkles, PlusCircle, Printer, Banknote } from 'lucide-react';
import { toast } from 'sonner';
import { motion, useReducedMotion } from 'framer-motion';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { z } from 'zod';

import AlertsBanner from '@/components/dashboard/AlertsBanner';
import PayrollHeroCard from '@/components/dashboard/PayrollHeroCard';
import { PeriodCardLoading } from '@/components/dashboard/PeriodCardLoading';
import { monthlyPayrollTotal } from '@/lib/payrollPresentation';
import SalesVsPayrollCard from '@/components/dashboard/SalesVsPayrollCard';
import BranchPayrollList from '@/components/dashboard/BranchPayrollList';
import VacationsPreview from '@/components/dashboard/VacationsPreview';
import AdminPendingCard from '@/components/dashboard/AdminPendingCard';
import BranchAttendanceToday from '@/components/dashboard/BranchAttendanceToday';
import FeedbackPreviewCard from '@/components/dashboard/FeedbackPreviewCard';
import UpcomingEventsCard from '@/components/dashboard/UpcomingEventsCard';
import IncompleteProfilesCard from '@/components/dashboard/IncompleteProfilesCard';

import { lazyWithRetry } from '@/lib/lazyWithRetry';
const PayrollTrendCard = lazyWithRetry(() => import('@/components/dashboard/PayrollTrendCard'));
import { todayMx } from '@/lib/leaderChecklist';

// --- Types ---
interface PayrollBySucursal {
  sucursal: string;
  iniciales: string;
  total: number;
  count: number;
}

// --- Helpers ---
const ventaMensualSchema = z.object({
  venta_total: z.string().trim().min(1).regex(/^\d+(\.\d{1,2})?$/).refine((v) => parseFloat(v) > 0).refine((v) => parseFloat(v) <= 99999999)
});

const MONTHS_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MONTHS_LONG = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const getCurrentPeriod = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-Q${now.getDate() <= 15 ? 1 : 2}`;
};

const getDaysToNextPayroll = () => {
  const now = new Date();
  const cd = now.getDate();
  const biz = (d: Date) => { const w = d.getDay(); if (w === 6) d.setDate(d.getDate() - 1); else if (w === 0) d.setDate(d.getDate() - 2); return d; };
  const p1 = biz(new Date(now.getFullYear(), now.getMonth(), 15));
  const p2 = biz(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const next = cd <= p1.getDate() ? p1 : p2;
  return Math.max(0, Math.ceil((next.getTime() - now.getTime()) / 86400000));
};

const formatPeriodShort = (p: string) => {
  const [, month, q] = p.split('-');
  return `${MONTHS_SHORT[parseInt(month) - 1]} Q${q.replace('Q', '')}`;
};

const formatPeriodLabel = (p: string) => {
  const [year, month, q] = p.split('-');
  return `${q === 'Q1' ? '1ra' : '2da'} quincena · ${MONTHS_LONG[parseInt(month) - 1]} ${year}`;
};

const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <h2 className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">{children}</h2>
);

const bentoItem = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const } },
};

const Tile = ({ className = '', children }: { className?: string; children: React.ReactNode }) => {
  const reduced = useReducedMotion();
  return <motion.div variants={reduced ? { hidden: { opacity: 1 }, show: { opacity: 1, transition: { duration: 0 } } } : bentoItem} className={`min-w-0 ${className}`}>{children}</motion.div>;
};

const SUSPICIOUS_KEY = ['admin', 'dashboard', 'suspicious'] as const;
const EMPTY_STATS = { activeEmployees: 0, currentPayroll: 0, daysToNextPayroll: 0, paidCount: 0, totalCount: 0 };

// --- Component ---
const Dashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const queryClient = useQueryClient();
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [availablePeriods, setAvailablePeriods] = useState<string[]>([]);

  // Sales
  const [ventaMensualInput, setVentaMensualInput] = useState('');
  const [savingVenta, setSavingVenta] = useState(false);

  const reduced = useReducedMotion();

  // --- Data fetching ---
  const { data: lateEmployees = [] } = useQuery({ ...SCREEN_QUERY, queryKey: ['admin', 'dashboard', 'late'], queryFn: async () => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
    const { data } = await supabase
      .from('attendance_records')
      .select('employee_id, recorded_at, employees(nombre, apellido, hora_entrada)')
      .eq('type', 'entrada').eq('is_late', true)
      .gte('recorded_at', `${firstDay}T00:00:00`).lte('recorded_at', `${lastDay}T23:59:59`)
      .order('recorded_at', { ascending: false });
    if (!data) return [];
    const map = new Map<string, { nombre: string; lateCount: number; lateDates: string[] }>();
    data.forEach((r: any) => {
      const empId = r.employee_id;
      if (!map.has(empId)) map.set(empId, { nombre: `${r.employees?.nombre || ''} ${r.employees?.apellido || ''}`.trim(), lateCount: 0, lateDates: [] });
      const entry = map.get(empId)!;
      entry.lateCount++;
      entry.lateDates.push(format(new Date(r.recorded_at), "d MMM HH:mm", { locale: es }));
    });
    return Array.from(map.values()).sort((a, b) => b.lateCount - a.lateCount);
  } });

  const { data: absences } = useQuery({ ...SCREEN_QUERY, queryKey: ['admin', 'dashboard', 'absences'], queryFn: async () => {
    const today = new Date().toISOString().split('T')[0];
    const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
    const { data } = await supabase
      .from('vacations')
      .select('fecha_inicio, fecha_fin, dias, employee_id, employees(nombre, apellido)')
      .eq('estado', 'aprobado').gte('fecha_inicio', today).lte('fecha_inicio', in30Days)
      .order('fecha_inicio').limit(5);
    const upcoming = (data || []).map((v: any) => ({
      nombre: `${v.employees?.nombre || ''} ${v.employees?.apellido || ''}`.trim(),
      fecha_inicio: v.fecha_inicio, fecha_fin: v.fecha_fin, dias: v.dias,
    })) as { nombre: string; fecha_inicio: string; fecha_fin: string; dias: number }[];

    // Permisos/licencias aprobados que siguen vigentes (terminan hoy o después)
    const { data: reqData } = await supabase
      .from('employee_requests')
      .select('details, type, employees(nombre, apellido)')
      .in('type', ['absence', 'justified_absence', 'permission', 'license'])
      .eq('status', 'aprobado');
    const SUBTIPO_LABEL: Record<string, string> = { licencia: 'Licencia', incapacidad: 'Incapacidad', falta: 'Falta justificada' };
    const permisos = (reqData || []).flatMap((r: any) => {
      const d = r.details as any;
      const inicio = d?.fecha_inicio || d?.fecha;
      const fin = d?.fecha_fin || d?.fecha_inicio || d?.fecha;
      if (!inicio || !fin || fin < today) return [];
      return [{
        nombre: `${r.employees?.nombre || ''} ${r.employees?.apellido || ''}`.trim(),
        fecha_inicio: inicio,
        fecha_fin: fin,
        tipo: SUBTIPO_LABEL[d?.subtipo] || 'Permiso',
      }];
    }).sort((a, b) => a.fecha_fin.localeCompare(b.fecha_fin)).slice(0, 6) as { nombre: string; fecha_inicio: string; fecha_fin: string; tipo: string }[];
    return { upcoming, permisos };
  } });
  const upcomingVacations = absences?.upcoming ?? [];
  const activePermisos = absences?.permisos ?? [];

  const { data: suspiciousAttempts = [] } = useQuery({ ...SCREEN_QUERY, queryKey: SUSPICIOUS_KEY, queryFn: async () => {
    const now = new Date();
    const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const { data } = await supabase
      .from('suspicious_attendance_logs')
      .select('id, latitude, longitude, distance_meters, max_distance_meters, attempted_type, created_at, employees(nombre, apellido), sucursales(nombre)')
      .gte('created_at', firstOfMonth).order('created_at', { ascending: false });
    return (data || []).map((r: any) => ({
      id: r.id,
      nombre: `${r.employees?.nombre || ''} ${r.employees?.apellido || ''}`.trim(),
      sucursal: r.sucursales?.nombre || '', distance: r.distance_meters,
      maxDistance: r.max_distance_meters, type: r.attempted_type,
      created_at: r.created_at, latitude: Number(r.latitude), longitude: Number(r.longitude),
    })) as { id: string; nombre: string; sucursal: string; distance: number; maxDistance: number; type: string; created_at: string; latitude: number; longitude: number }[];
  } });

  const periodQuery = useQuery({
    ...SCREEN_QUERY, queryKey: ['admin', 'dashboard', 'period', selectedPeriod],
    enabled: !!selectedPeriod,
    placeholderData: keepPreviousData,
    queryFn: async () => {
    const period = selectedPeriod;
    const month = period.substring(0, 7);
      const [payrollRes, sucursalesRes, ventaRes, mensualRes] = await Promise.all([
        supabase.from('payroll').select('total_pagar, pagado, employees!inner(sucursal, activo)').eq('periodo', period).eq('employees.activo', true),
        supabase.from('sucursales').select('nombre, iniciales'),
        supabase.from('ventas_mensuales').select('venta_total').eq('periodo', month).maybeSingle(),
        supabase.from('payroll').select('total_pagar, employees!inner(activo)').like('periodo', `${month}%`).eq('employees.activo', true),
      ]);

      const rows = (payrollRes.data || []) as any[];
      let pendingTotal = 0, pending = 0, paid = 0;
      const grouped = new Map<string, { total: number; count: number }>();
      for (const row of rows) {
        const amount = Number(row.total_pagar || 0);
        if (row.pagado) paid++; else { pending++; pendingTotal += amount; }
        const s = row.employees?.sucursal || 'Sin sucursal';
        const g = grouped.get(s) || { total: 0, count: 0 };
        g.total += amount; g.count++;
        grouped.set(s, g);
      }

      const iniciales = new Map((sucursalesRes.data || []).map((s: any) => [s.nombre, s.iniciales || s.nombre]));
      const payrollBySucursal: PayrollBySucursal[] = Array.from(grouped.entries())
        .map(([sucursal, g]) => ({ sucursal, iniciales: iniciales.get(sucursal) || sucursal, ...g }))
        .sort((a, b) => b.total - a.total);

      const venta = ventaRes.data ? Number(ventaRes.data.venta_total).toString() : '';
      return {
        payrollBySucursal,
        stats: { activeEmployees: rows.length, currentPayroll: pendingTotal, daysToNextPayroll: getDaysToNextPayroll(), paidCount: paid, totalCount: rows.length },
        pendingPayments: pending,
        ventaMensual: venta,
        totalNominaMensual: monthlyPayrollTotal(mensualRes.data || []),
        monthlyPayrollError: !!mensualRes.error,
      };
    },
  });
  useEffect(() => {
    if (!periodQuery.isError) return;
    console.error('Error cargando dashboard:', periodQuery.error);
    toast.error('No se pudo cargar la información del período');
  }, [periodQuery.isError, periodQuery.error]);
  const periodData = periodQuery.data;
  const loading = !!selectedPeriod && periodQuery.isFetching && (periodQuery.isPlaceholderData || !periodData);
  const initialLoading = !selectedPeriod || (periodQuery.isPending && !periodQuery.isError);
  const stats = periodData?.stats ?? EMPTY_STATS;
  const pendingPayments = periodData?.pendingPayments ?? 0;
  const payrollBySucursal = periodData?.payrollBySucursal ?? [];
  const ventaMensual = periodData?.ventaMensual ?? '';
  const totalNominaMensual = periodData?.totalNominaMensual ?? 0;
  useEffect(() => {
    if (periodData && !periodQuery.isPlaceholderData) setVentaMensualInput(periodData.ventaMensual);
  }, [periodData, periodQuery.isPlaceholderData]);

  const handleSaveVentaMensual = useCallback(async () => {
    const validation = ventaMensualSchema.safeParse({ venta_total: ventaMensualInput });
    if (!validation.success) { toast.error('Ingresa un monto válido'); return; }
    setSavingVenta(true);
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      const { error } = await supabase.from('ventas_mensuales').upsert(
        { periodo: selectedPeriod.substring(0, 7), venta_total: parseFloat(ventaMensualInput), created_by: authUser?.id },
        { onConflict: 'periodo' }
      );
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard', 'period'] });
      toast.success('Venta guardada');
    } catch { toast.error('Error al guardar'); }
    finally { setSavingVenta(false); }
  }, [ventaMensualInput, selectedPeriod, queryClient]);

  // --- Effects ---
  useEffect(() => {
    // Genera 9 períodos: 6 hacia atrás y 3 hacia adelante desde la quincena actual
    const now = new Date();
    let y = now.getFullYear(), m = now.getMonth() + 1, q = now.getDate() <= 15 ? 1 : 2;
    for (let i = 0; i < 6; i++) { if (q === 1) { q = 2; m--; if (m < 1) { m = 12; y--; } } else { q = 1; } }
    const periods: string[] = [];
    for (let i = 0; i < 9; i++) {
      periods.push(`${y}-${String(m).padStart(2, '0')}-Q${q}`);
      if (q === 1) { q = 2; } else { q = 1; m++; if (m > 12) { m = 1; y++; } }
    }
    setAvailablePeriods(periods.sort().reverse());
    setSelectedPeriod(getCurrentPeriod());
  }, []);

  const { data: adminNickname = null } = useQuery({
    queryKey: ['admin', 'nickname', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data } = await supabase.from('user_roles').select('nickname').eq('user_id', user!.id).maybeSingle();
      return data?.nickname ?? null;
    },
  });

  // Realtime: refresca intentos sospechosos al llegar nuevos
  useEffect(() => {
    const channel = supabase
      .channel('suspicious-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'suspicious_attendance_logs' }, () => {
        queryClient.invalidateQueries({ queryKey: SUSPICIOUS_KEY });
        toast.error('🚨 Nuevo intento de asistencia fuera de rango detectado', { duration: 8000 });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [queryClient]);

  // --- Derived ---
  const payrollPct = useMemo(() => {
    const venta = parseFloat(ventaMensual);
    return venta > 0 ? ((totalNominaMensual / venta) * 100).toFixed(1) : null;
  }, [ventaMensual, totalNominaMensual]);

  // --- Loading state ---
  if (initialLoading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <div className="h-8 w-64 bg-muted rounded-lg animate-pulse" />
          <div className="h-4 w-96 max-w-full bg-muted rounded-lg animate-pulse" />
        </div>
        <div className="h-44 bg-muted rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
          <div className="h-40 bg-muted rounded-xl animate-pulse md:col-span-6 lg:col-span-8" />
          <div className="h-40 bg-muted rounded-xl animate-pulse md:col-span-6 lg:col-span-4" />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="h-40 bg-muted rounded-xl animate-pulse" />
          <div className="h-40 bg-muted rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  // --- Empty state ---
  if (availablePeriods.length === 0) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center px-6">
        <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center mb-6 shadow-elev-sm ">
          <Sparkles className="h-10 w-10 text-primary-foreground" />
        </div>
        <h1 className="text-3xl font-bold text-center mb-2">Hoy en tus sucursales</h1>
        <p className="text-muted-foreground text-center mb-8 max-w-sm">Aún no hay quincenas generadas.</p>
        <Button asChild size="lg" className="rounded-lg px-8 h-12 text-base shadow-elev-sm  admin-touch">
          <Link to="/settings"><PlusCircle className="mr-2 h-5 w-5" />Ir a Configuraciones</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="pb-10 space-y-6">
      <motion.header initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : { duration: 0.35 }} className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-primary">{formatPeriodLabel(selectedPeriod)}</p>
          <h1 className="mt-2 text-2xl font-bold text-foreground lg:text-3xl">Hoy en tus sucursales</h1>
          <p className="mt-2 text-sm text-muted-foreground">{format(new Date(`${todayMx()}T12:00:00`), "EEEE d 'de' MMMM", { locale: es })} · {stats.daysToNextPayroll === 0 ? 'El pago es hoy' : `${stats.daysToNextPayroll} días para el pago`}</p>
        </div>
        <div className="flex w-full flex-col gap-2 lg:w-auto lg:flex-row">
          <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
            <SelectTrigger className="h-11 w-full bg-card text-sm lg:w-36 admin-touch admin-field" aria-label="Período"><SelectValue /></SelectTrigger>
            <SelectContent className="rounded-xl shadow-elev-lg">{availablePeriods.map(p => <SelectItem key={p} value={p}>{formatPeriodShort(p)}</SelectItem>)}</SelectContent>
          </Select>
          <Button asChild variant="outline" className="h-11 w-full lg:w-auto admin-touch"><Link to={`/payroll?period=${encodeURIComponent(selectedPeriod)}&view=excel`}><Printer />Planilla a pagar</Link></Button>
        </div>
      </motion.header>
      <PrimerosPasos />
      <InstallAppButton portal="admin" variant="home" />

      {/* Alertas primero: lo urgente arriba */}
      <AlertsBanner suspiciousAttempts={suspiciousAttempts} lateEmployees={lateEmployees} />

      {/* Bento principal */}
      <motion.div
        initial={reduced ? false : "hidden"}
        animate="show"
        variants={{ show: { transition: { staggerChildren: reduced ? 0 : 0.06 } } }}
        className="grid grid-cols-1 gap-4 lg:grid-cols-12 auto-rows-auto"
      >
        <Tile className="lg:col-span-7">
          <PayrollHeroCard
            loading={loading}
            period={selectedPeriod}
            currentPayroll={stats.currentPayroll}
            paidCount={stats.paidCount}
            totalCount={stats.totalCount}
            activeEmployees={stats.activeEmployees}
            pendingPayments={pendingPayments}
            daysToNextPayroll={stats.daysToNextPayroll}
          />
        </Tile>
        <Tile className="lg:col-span-5"><AdminPendingCard /></Tile>
        <Tile className="lg:col-span-12">
          <PeriodCardLoading loading={loading} label="Cargando gasto mensual…">
            <section aria-label="Gasto mensual en nómina" className="rounded-xl border border-border bg-card p-5 shadow-elev-sm lg:p-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"><Banknote className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />Gasto mensual en nómina</h2>
                  <p className="mt-2 text-sm text-muted-foreground">{MONTHS_LONG[Number(selectedPeriod.slice(5, 7)) - 1]} {selectedPeriod.slice(0, 4)} · 1ra + 2da quincena</p>
                  <p className="mt-1 text-xs text-muted-foreground">Incluye nóminas pagadas y pendientes</p>
                </div>
                {periodData?.monthlyPayrollError ? <p role="status" className="text-sm text-destructive">No se pudo cargar el gasto mensual</p> : <p className="break-words text-3xl font-extrabold tabular-nums text-foreground lg:text-4xl">{new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(totalNominaMensual)}<span className="ml-2 text-xs font-medium text-muted-foreground">MXN</span></p>}
              </div>
            </section>
          </PeriodCardLoading>
        </Tile>
        <Tile className="lg:col-span-5"><BranchAttendanceToday /></Tile>
        <Tile className="lg:col-span-7"><React.Suspense fallback={<div className="h-[300px] rounded-xl border border-border bg-card" aria-hidden />}><PayrollTrendCard period={selectedPeriod} /></React.Suspense></Tile>
        {(upcomingVacations.length > 0 || activePermisos.length > 0) && <Tile className="lg:col-span-7"><VacationsPreview vacations={upcomingVacations} permisos={activePermisos} /></Tile>}
        <Tile className="lg:col-span-5"><UpcomingEventsCard /></Tile>
        <Tile className="lg:col-span-12"><FeedbackPreviewCard /></Tile>
      </motion.div>

      {/* Detalle del período */}
      <section className="space-y-3">
        <SectionTitle>Detalle del período</SectionTitle>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
          {(loading || payrollBySucursal.length > 0) && (
            <div className="lg:col-span-7">
              <BranchPayrollList
                loading={loading}
                data={payrollBySucursal}
                onBranchClick={(s) => navigate(`/payroll?period=${encodeURIComponent(selectedPeriod)}&branch=${encodeURIComponent(s)}`)}
              />
            </div>
          )}
          <div className={loading || payrollBySucursal.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'}>
            <SalesVsPayrollCard
              loading={loading}
              ventaMensualInput={ventaMensualInput}
              onInputChange={setVentaMensualInput}
              onSave={handleSaveVentaMensual}
              saving={savingVenta}
              payrollPct={payrollPct}
              ventaMensual={ventaMensual}
              totalNominaMensual={totalNominaMensual}
            />
          </div>
        </div>
      </section>

      <section className="space-y-3"><SectionTitle>Equipo</SectionTitle><IncompleteProfilesCard /></section>
    </div>
  );
};

export default Dashboard;
