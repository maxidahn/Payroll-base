import { omitirIncidencias, incidenciasDesdePorSucursal } from '@/lib/receiptIncidents';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Receipt, Download, ChevronDown, ChevronUp, Eye } from 'lucide-react';
import { format } from 'date-fns';
import { printPayrollReceipts } from '@/lib/generatePayrollReceipts';
import { fetchEmployerContributions } from '@/lib/employerContributions';
import { EmployerContributionsBlock } from '@/components/employer-payments/EmployerContributionsBlock';
import { buildReceiptMaps } from '@/lib/payrollReceiptBuilder';
import { getHolidayDates } from '@/lib/holidays';
import { usePortalReceipts, fetchPortalReceiptsEnabled } from '@/hooks/usePortalReceipts';
import { logoClaroUrl } from '@/lib/empresa';

const PortalPayroll = () => {
  const { employeeId } = useAuth();
  const navigate = useNavigate();
  const [payrolls, setPayrolls] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [printing, setPrinting] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const receipts = usePortalReceipts();
  const featureEnabled = receipts.data === true && !receipts.isError;

  useEffect(() => {
    if (!receipts.isPending && !featureEnabled) navigate('/portal', { replace: true });
  }, [navigate, featureEnabled, receipts.isPending]);

  useEffect(() => {
    if (employeeId && featureEnabled) fetchPayrolls();
    else setPayrolls([]);
  }, [employeeId, featureEnabled]);

  const PAYROLL_LIST_FIELDS = `id, employee_id, periodo, fecha_inicio, fecha_fin, dias_trabajados,
    salario_quincenal_calculado, bono_puntualidad_monto, bono_productividad_monto,
    bono_puntualidad_excluido, bono_puntualidad_descuento_pct, bono_puntualidad_comentario,
    bono_productividad_excluido, bono_productividad_descuento_pct, bono_productividad_comentario,
    bonos, descuentos, adelantos, aguinaldo, total_pagar, pagado, fecha_pago, forma_pago,
    origen_pago, comentarios`;

  const fetchPayrolls = async () => {
    if (!employeeId || !featureEnabled) return;
    const { data } = await supabase
      .from('payroll')
      .select(PAYROLL_LIST_FIELDS)
      .eq('employee_id', employeeId)
      .or(`pagado.eq.true,fecha_inicio.lte.${new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' })}`)
      .order('fecha_fin', { ascending: false });
    setPayrolls(data || []);
    setLoading(false);
  };

  const handleReceipt = async (payroll: any, previewOnly = false) => {
    if (!employeeId || !featureEnabled) return;
    if (previewOnly) setPreviewing(payroll.id);
    else setPrinting(payroll.id);
    try {
      if (!(await fetchPortalReceiptsEnabled())) { navigate('/portal', { replace: true }); return; }
      const monthPrefix = payroll.periodo?.substring(0, 7) || '';
      const monthStart = `${monthPrefix}-01`;
      const monthEndDate = new Date(parseInt(monthPrefix.split('-')[0]), parseInt(monthPrefix.split('-')[1]), 0);
      const monthEnd = `${monthPrefix}-${String(monthEndDate.getDate()).padStart(2, '0')}`;

      const [empRes, lateRes, allEntriesRes, approvedAbsencesRes, empScheduleRes, compRes] = await Promise.all([
        supabase.from('employees').select('nombre, apellido, puesto, rfc, bono_puntualidad, bono_productividad, hora_entrada, asistencia_requerida, sucursal, tipo_contratacion').eq('id', employeeId!).single(),
        supabase.from('attendance_records').select('recorded_at, is_late, employees(hora_entrada)').eq('employee_id', employeeId!).eq('type', 'entrada').eq('is_late', true).gte('recorded_at', `${monthStart}T00:00:00`).lte('recorded_at', `${monthEnd}T23:59:59`),
        supabase.from('attendance_records').select('recorded_at').eq('employee_id', employeeId!).eq('type', 'entrada').gte('recorded_at', `${payroll.fecha_inicio}T00:00:00`).lte('recorded_at', `${payroll.fecha_fin}T23:59:59`),
        supabase.from('employee_requests').select('details').eq('employee_id', employeeId!).in('type', ['justified_absence', 'absence', 'permission', 'license']).eq('status', 'aprobado'),
        supabase.from('employees').select('horarios_por_dia, salario_mensual, fecha_ingreso').eq('id', employeeId!).single(),
        supabase.from('bonuses').select('monto, fecha, concepto').eq('employee_id', employeeId!).gte('fecha', payroll.fecha_inicio).lte('fecha', payroll.fecha_fin).or('concepto.ilike.[COMPENSACIÓN]%,concepto.ilike.[VACACIONES]%'),
      ]);
      const vacationsRes = await supabase.from('vacations').select('fecha_inicio, fecha_fin').eq('employee_id', employeeId!).eq('estado', 'aprobado').lte('fecha_inicio', payroll.fecha_fin).gte('fecha_fin', payroll.fecha_inicio);
      const vacationDates = new Set<string>();
      (vacationsRes.data || []).forEach((v: any) => {
        for (let dd = new Date(v.fecha_inicio + 'T12:00:00'); dd <= new Date(v.fecha_fin + 'T12:00:00'); dd.setDate(dd.getDate() + 1)) {
          vacationDates.add(`${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, '0')}-${String(dd.getDate()).padStart(2, '0')}`);
        }
      });

      const emp = empRes.data;
      if (!emp) throw new Error('Employee not found');

      const receiptItem = { ...payroll, employees: emp };

      const incidenciasDesde = await incidenciasDesdePorSucursal();
      const skipIncidents = omitirIncidencias(payroll.fecha_inicio, incidenciasDesde[emp.sucursal || ''], emp.asistencia_requerida);
      const incidents: { fecha: string; tipo: 'retardo' | 'inasistencia' | 'vacaciones'; detalle?: string; montoDescontado?: number }[] = [];
      const perDay = empScheduleRes.data?.horarios_por_dia as Record<string, { entrada?: string; salida?: string; activo?: boolean }> | null;
      const salarioDiario = (empScheduleRes.data?.salario_mensual || 0) / 30;
      const DAY_MAP = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

      if (!skipIncidents) {
        const holidayDates = await getHolidayDates();
        // Approved absence dates (excluded from inasistencia)
        const approvedAbsenceDates = new Set<string>();
        (approvedAbsencesRes.data || []).forEach((r: any) => {
          const d = r.details || {};
          if (d.fecha) approvedAbsenceDates.add(d.fecha);
          if (d.fecha_inicio) {
            const fin = d.fecha_fin || d.fecha_inicio;
            const start = new Date(d.fecha_inicio + 'T12:00:00');
            const end = new Date(fin + 'T12:00:00');
            for (let dd = new Date(start); dd <= end; dd.setDate(dd.getDate() + 1)) {
              approvedAbsenceDates.add(`${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, '0')}-${String(dd.getDate()).padStart(2, '0')}`);
            }
          }
        });
        // Add holidays as excused
        holidayDates.forEach(h => approvedAbsenceDates.add(h));

        (lateRes.data || []).forEach((r: any) => {
          const recordedAt = new Date(r.recorded_at);
          const dayKey = `${recordedAt.getFullYear()}-${String(recordedAt.getMonth() + 1).padStart(2, '0')}-${String(recordedAt.getDate()).padStart(2, '0')}`;
          if (holidayDates.has(dayKey)) return;
          const timeStr = `${String(recordedAt.getHours()).padStart(2, '0')}:${String(recordedAt.getMinutes()).padStart(2, '0')}`;
          const dateStr = `${String(recordedAt.getDate()).padStart(2, '0')}/${String(recordedAt.getMonth() + 1).padStart(2, '0')}`;
          const horaEntrada = r.employees?.hora_entrada ? String(r.employees.hora_entrada).substring(0, 5) : '';
          incidents.push({ fecha: dateStr, tipo: 'retardo', detalle: horaEntrada ? `Horario: ${horaEntrada}, Llegó: ${timeStr}` : `Llegó: ${timeStr}`, montoDescontado: undefined });
        });

        // Absences
        const entryDates = new Set(
          (allEntriesRes.data || []).map((r: any) => {
            const d = new Date(r.recorded_at);
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          })
        );
        const today = new Date(); today.setHours(23, 59, 59, 999);
        const periodStart = new Date(payroll.fecha_inicio + 'T12:00:00');
        const periodEnd = new Date(payroll.fecha_fin + 'T12:00:00');
        // Hire date — never count days before the employee was hired
        const fechaIngresoStr = empScheduleRes.data?.fecha_ingreso as string | undefined;
        const fechaIngreso = fechaIngresoStr ? new Date(fechaIngresoStr + 'T12:00:00') : null;
        const effectiveStart = fechaIngreso && fechaIngreso > periodStart ? fechaIngreso : periodStart;
        const checkEnd = periodEnd > today ? today : periodEnd;

        // Si la nómina ya pagó todos los días esperados, no mostrar inasistencias
        // (fueron justificadas/perdonadas y no se descontaron).
        const msPerDay = 1000 * 60 * 60 * 24;
        const diasEsperados = effectiveStart > periodEnd
          ? 0
          : Math.round((periodEnd.getTime() - effectiveStart.getTime()) / msPerDay) + 1;
        const salarioEsperadoContrato = Math.round(salarioDiario * diasEsperados);
        const nominaCubrioTodo = (Number(payroll.dias_trabajados) || 0) >= diasEsperados
          || (diasEsperados > 0 && Math.round(Number(payroll.salario_quincenal_calculado) || 0) >= salarioEsperadoContrato);

        for (let d = new Date(effectiveStart); d <= periodEnd; d.setDate(d.getDate() + 1)) {
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          if (vacationDates.has(key) && d.getDay() !== 0 && !holidayDates.has(key)) {
            incidents.push({ fecha: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`, tipo: 'vacaciones' });
          }
        }

        if (!nominaCubrioTodo) {
          for (let d = new Date(effectiveStart); d <= checkEnd; d.setDate(d.getDate() + 1)) {
            const dow = d.getDay();
            if (dow === 0) continue; // Always skip Sunday
            // Check per-day schedule
            if (perDay) {
              const dk = DAY_MAP[dow];
              const ds = perDay[dk];
              if (!ds || ds.activo === false) continue;
            }
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            if (!entryDates.has(key) && !approvedAbsenceDates.has(key) && !vacationDates.has(key)) {
              incidents.push({ fecha: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`, tipo: 'inasistencia', detalle: 'Sin registro de entrada', montoDescontado: Math.round(salarioDiario) });
            }
          }
        }
      }

      const incidentsMap = incidents.length > 0 ? { [employeeId!]: incidents } : undefined;

      const compensations = (compRes.data || []).map((c: any) => ({ concepto: c.concepto, monto: Number(c.monto), fecha: c.fecha }));
      const novedadesMap = compensations.length > 0
        ? { [employeeId!]: { advances: [], deductions: [], compensations } }
        : undefined;

      await printPayrollReceipts(
        [receiptItem],
        (item) => item.total_pagar,
        payroll.periodo,
        logoClaroUrl(),
        undefined,
        novedadesMap,
        incidentsMap,
        previewOnly,
        await fetchEmployerContributions(payroll.periodo).catch(() => ({}))
      );
    } catch {
      // Silent fail
    } finally {
      setPrinting(null);
      setPreviewing(null);
    }
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(amount);

  if (loading || !featureEnabled) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold text-foreground">Mis Recibos de Nómina</h1>
        <p className="text-xs sm:text-sm text-muted-foreground">Historial de pagos — toca uno para ver detalles</p>
      </div>

      {payrolls.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Receipt className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-muted-foreground">No tienes recibos de nómina aún</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {payrolls.map((p) => {
            const isExpanded = expandedId === p.id;
            return (
              <Card key={p.id} className="cursor-pointer transition-shadow hover:shadow-md" onClick={() => setExpandedId(isExpanded ? null : p.id)}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-foreground">{p.periodo}</p>
                        {isExpanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {format(new Date(p.fecha_inicio + 'T12:00:00'), 'dd/MM/yyyy')} — {format(new Date(p.fecha_fin + 'T12:00:00'), 'dd/MM/yyyy')}
                      </p>
                    </div>
                    <div className="text-right space-y-1">
                      <p className="text-lg font-bold text-foreground">{formatCurrency(p.total_pagar)}</p>
                      <Badge variant={p.pagado ? 'default' : 'secondary'}>
                        {p.pagado ? 'Pagado' : 'Pendiente'}
                      </Badge>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-border space-y-3" onClick={e => e.stopPropagation()}>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                        <div>
                          <p className="text-xs text-muted-foreground">Salario quincenal</p>
                          <p className="font-medium">{formatCurrency(p.salario_quincenal_calculado)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Días trabajados</p>
                          <p className="font-medium">{p.dias_trabajados}</p>
                        </div>
                        {Number(p.bonos) > 0 && (
                          <div>
                            <p className="text-xs text-muted-foreground">Bonos</p>
                            <p className="font-medium text-primary">+{formatCurrency(p.bonos)}</p>
                          </div>
                        )}
                        {Number(p.descuentos) > 0 && (
                          <div>
                            <p className="text-xs text-muted-foreground">Descuentos</p>
                            <p className="font-medium text-destructive">-{formatCurrency(p.descuentos)}</p>
                          </div>
                        )}
                        {Number(p.adelantos) > 0 && (
                          <div>
                            <p className="text-xs text-muted-foreground">Adelantos</p>
                            <p className="font-medium text-destructive">-{formatCurrency(p.adelantos)}</p>
                          </div>
                        )}
                        {(Number(p.bono_puntualidad_monto) || 0) > 0 && (
                          <div>
                            <p className="text-xs text-muted-foreground">
                              Bono puntualidad{p.bono_puntualidad_excluido && p.bono_puntualidad_descuento_pct ? ` (${p.bono_puntualidad_descuento_pct}% excluido)` : ''}
                            </p>
                            <p className="font-medium text-primary">
                              {formatCurrency(p.bono_puntualidad_excluido && p.bono_puntualidad_descuento_pct
                                ? Math.round(Number(p.bono_puntualidad_monto) * (100 - p.bono_puntualidad_descuento_pct) / 100)
                                : Number(p.bono_puntualidad_monto))}
                            </p>
                          </div>
                        )}
                        {(Number(p.bono_productividad_monto) || 0) > 0 && (
                          <div>
                            <p className="text-xs text-muted-foreground">
                              Bono productividad{p.bono_productividad_excluido && p.bono_productividad_descuento_pct ? ` (${p.bono_productividad_descuento_pct}% excluido)` : ''}
                            </p>
                            <p className="font-medium text-primary">
                              {formatCurrency(p.bono_productividad_excluido && p.bono_productividad_descuento_pct
                                ? Math.round(Number(p.bono_productividad_monto) * (100 - p.bono_productividad_descuento_pct) / 100)
                                : Number(p.bono_productividad_monto))}
                            </p>
                          </div>
                        )}
                        {(Number(p.aguinaldo) || 0) > 0 && (
                          <div>
                            <p className="text-xs text-muted-foreground">Aguinaldo</p>
                            <p className="font-medium text-primary">+{formatCurrency(p.aguinaldo)}</p>
                          </div>
                        )}
                        {p.forma_pago && (
                          <div>
                            <p className="text-xs text-muted-foreground">Forma de pago</p>
                            <p className="font-medium capitalize">{p.forma_pago}</p>
                          </div>
                        )}
                      </div>

                      <EmployerContributionsBlock periodo={p.periodo} employeeId={p.employee_id || employeeId || ''} />

                      {p.comentarios && (
                        <div>
                          <p className="text-xs text-muted-foreground">Comentarios</p>
                          <p className="text-sm whitespace-pre-wrap">{p.comentarios}</p>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleReceipt(p, true)}
                          disabled={previewing === p.id}
                        >
                          <Eye className="h-4 w-4 mr-2" />
                          {previewing === p.id ? 'Abriendo...' : 'Ver recibo'}
                        </Button>
                        {p.pagado && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleReceipt(p)}
                            disabled={printing === p.id}
                          >
                            <Download className="h-4 w-4 mr-2" />
                            {printing === p.id ? 'Generando...' : 'Imprimir recibo'}
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PortalPayroll;