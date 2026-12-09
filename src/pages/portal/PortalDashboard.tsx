import { readVacationHistory } from '@/lib/vacationHistory';
import { vacationBalance } from '@/lib/vacationBalance';
import type { VacationCycle } from '@/lib/vacationBalance';
import VacationExpiryNotice from '@/components/portal/VacationExpiryNotice';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { getMiEmpleado } from '@/lib/appCache';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Receipt, DollarSign, Bell, Check, X, Clock, ScanLine, Briefcase, MapPin, CalendarDays, User, TrendingDown, TrendingUp, Gift, AlertCircle, Wallet } from 'lucide-react';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Link } from 'react-router-dom';
import WeatherWidget from '@/components/portal/WeatherWidget';
import { format } from 'date-fns';
import ProfileCompletionWizard, { isProfileIncomplete } from '@/components/portal/ProfileCompletionWizard';
import VacationRing from '@/components/portal/VacationRing';
import AnnouncementCarousel from '@/components/portal/AnnouncementCarousel';
import QuincenaProgress from '@/components/portal/QuincenaProgress';
import LeaderBranchSummary from '@/components/portal/LeaderBranchSummary';
import KudosFeedCard from '@/components/portal/KudosFeedCard';
import { useKudosEnabled } from '@/hooks/useKudosEnabled';

const safeFormat = (dateStr: string | null | undefined, pattern: string, suffix = '') => {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr + suffix);
    return isNaN(d.getTime()) ? '—' : format(d, pattern);
  } catch { return '—'; }
};

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return { text: 'Buenos días', emoji: '☀️' };
  if (hour < 19) return { text: 'Buenas tardes', emoji: '🌤️' };
  return { text: 'Buenas noches', emoji: '🌙' };
};

const PortalDashboard = () => {
  const { employeeId, isAdmin, isHR } = useAuth();
  const { enabled: kudosEnabled } = useKudosEnabled();
  const [employee, setEmployee] = useState<any>(null);
  const [nextPayroll, setNextPayroll] = useState<any>(null);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [recentRequests, setRecentRequests] = useState<any[]>([]);
  const [vacationInfo, setVacationInfo] = useState<{ days: number; used: number; available: number; cycles: VacationCycle[] } | null>(null);
  const [novedades, setNovedades] = useState<{ type: string; label: string; monto: number }[]>([]);
  const [salaryHistory, setSalaryHistory] = useState<any[]>([]);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [retrying, setRetrying] = useState(false);
  

  // Wizard now opens only via the banner CTA — no auto-open to reduce friction.

  const handleWizardClose = (open: boolean) => {
    setWizardOpen(open);
  };

  useEffect(() => {
    if (employeeId) fetchData();
  }, [employeeId]);

  const fetchData = async () => {
    const id = employeeId;
    if (!id) return;
    const failed: string[] = [];
    const yearStart = new Date().getFullYear() + '-01-01';
    const yearEnd = new Date().getFullYear() + '-12-31';
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const check = <T extends { error: any }>(r: PromiseSettledResult<T>, label: string): T | null => {
      if (r.status === 'rejected' || r.value.error) { failed.push(label); return null; }
      return r.value;
    };

    const [empR, vacsR, payR, annsR, countR, recentR, advR, dedR, bonR, salR] = await Promise.allSettled([
      getMiEmpleado(id),
      readVacationHistory(supabase, id),
      supabase.from('payroll')
        .select('id, periodo, fecha_inicio, fecha_fin, total_pagar, dias_trabajados, salario_quincenal_calculado, bono_puntualidad_monto, bono_productividad_monto')
        .eq('employee_id', id).eq('pagado', false).order('fecha_fin', { ascending: true }).limit(1).maybeSingle(),
      supabase.from('company_announcements').select('id, title, content, image_url, sucursal, created_at')
        .eq('active', true).order('created_at', { ascending: false }).limit(5),
      supabase.from('employee_requests').select('*', { count: 'exact', head: true })
        .eq('employee_id', id).eq('status', 'pendiente'),
      supabase.from('employee_requests').select('id, type, status, details, reject_reason, created_at')
        .eq('employee_id', id).gte('created_at', thirtyDaysAgo.toISOString())
        .order('created_at', { ascending: false }).limit(10),
      supabase.from('advances').select('monto, motivo, aplicado_en_quincena').eq('employee_id', id).eq('aplicado_en_quincena', false),
      supabase.from('deductions').select('monto, concepto, aplicado').eq('employee_id', id).eq('aplicado', false),
      supabase.from('bonuses').select('monto, concepto, aplicado, advance_id').eq('employee_id', id).eq('aplicado', false),
      supabase.from('salary_history').select('id, fecha, salario_anterior, salario_nuevo, motivo, estado')
        .eq('employee_id', id).order('fecha', { ascending: false }).limit(10),
    ]);

    const emp = empR.status === 'fulfilled' ? empR.value : null;
    if (empR.status === 'rejected' || !emp) failed.push('tu perfil');
    setEmployee(emp);

    const vacs = check(vacsR as any, 'vacaciones') as any;
    if (emp && vacs) {
      const balance = vacationBalance(emp.fecha_ingreso, vacs.data || []);
      setVacationInfo({ days: balance.entitled, used: balance.used, available: balance.available, cycles: balance.cycles });
    }

    const pay = check(payR as any, 'próxima nómina') as any;
    if (pay) setNextPayroll(pay.data);

    const anns = check(annsR as any, 'avisos') as any;
    if (anns) setAnnouncements((anns.data || []).filter((a: any) => !a.sucursal || a.sucursal === emp?.sucursal));

    const cnt = check(countR as any, 'solicitudes pendientes') as any;
    if (cnt) setPendingRequests(cnt.count ?? 0);

    const recent = check(recentR as any, 'mis solicitudes') as any;
    if (recent) setRecentRequests(recent.data || []);

    const adv = check(advR as any, 'novedades') as any;
    const ded = check(dedR as any, 'novedades') as any;
    const bon = check(bonR as any, 'novedades') as any;
    if (adv && ded && bon) {
      const items: { type: string; label: string; monto: number }[] = [];
      (adv.data || []).forEach((a: any) => items.push({ type: 'adelanto', label: a.motivo || 'Adelanto', monto: Number(a.monto) }));
      (ded.data || []).forEach((d: any) => items.push({ type: 'descuento', label: d.concepto || 'Descuento', monto: Number(d.monto) }));
      (bon.data || []).forEach((b: any) => {
        if (b.advance_id) return;
        const isComp = b.concepto?.startsWith('[COMPENSACIÓN]');
        items.push({ type: isComp ? 'compensacion' : 'bono', label: (isComp ? b.concepto?.replace('[COMPENSACIÓN]', '').trim() : b.concepto) || 'Bono', monto: Number(b.monto) });
      });
      setNovedades(items);
    }

    const sal = check(salR as any, 'historial salarial') as any;
    if (sal) setSalaryHistory(sal.data || []);

    setLoadErrors(Array.from(new Set(failed)));
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(amount);

  const typeLabels: Record<string, string> = {
    vacation: 'Vacaciones',
    advance: 'Adelanto',
    justified_absence: 'Licencia / Falta justificada',
    schedule_change: 'Cambio de horario',
  };

  const statCards = [
    {
      label: 'Próxima nómina',
      value: nextPayroll ? formatCurrency(nextPayroll.total_pagar) : '—',
      sub: nextPayroll?.periodo,
      icon: Receipt,
      gradient: 'from-primary/15 to-primary/5',
      iconColor: 'text-primary',
    },
    (() => {
      const base = employee?.salario_mensual || 0;
      const bp = employee?.bono_puntualidad || 0;
      const bprod = employee?.bono_productividad || 0;
      const total = base + bp + bprod;
      const hasBonos = bp > 0 || bprod > 0;
      return {
        label: 'Compensación mensual',
        value: employee ? formatCurrency(total) : '—',
        sub: hasBonos ? 'Incluye bonos' : undefined,
        icon: DollarSign,
        gradient: 'from-amber-500/15 to-amber-500/5',
        iconColor: 'text-warm',
      };
    })(),
    {
      label: 'Solicitudes pendientes',
      value: String(pendingRequests),
      icon: Clock,
      gradient: 'from-purple-500/15 to-purple-500/5',
      iconColor: 'text-purple-600',
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {loadErrors.length > 0 && (
        <div role="alert" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
          <div className="flex items-start gap-2 text-sm">
            <AlertCircle className="h-4 w-4 mt-0.5 text-destructive shrink-0" />
            <span>No se pudo cargar: {loadErrors.join(', ')}. Revisa tu conexión.</span>
          </div>
          <button
            type="button"
            disabled={retrying}
            onClick={async () => { setRetrying(true); try { await fetchData(); } finally { setRetrying(false); } }}
            className="min-h-[44px] rounded-xl border border-border bg-card px-4 text-sm font-medium hover:bg-muted disabled:opacity-60"
          >
            {retrying ? 'Reintentando…' : 'Reintentar'}
          </button>
        </div>
      )}
      {/* Hero header */}
      <div className="bento bg-grain bg-gradient-to-br from-primary/12 via-card to-warm/10 p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Avatar className="h-14 w-14 border-2 border-primary/25 shadow-sm shrink-0">
              {employee?.avatar_url ? (
                <AvatarImage src={employee.avatar_url} alt={employee?.nombre} className="object-cover" />
              ) : null}
              <AvatarFallback className="bg-secondary text-secondary-foreground text-lg">
                <User className="h-7 w-7" />
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-[0.08em] font-semibold text-primary/80">
                {getGreeting().text} {getGreeting().emoji}
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-foreground leading-tight truncate">
                {employee?.nombre?.split(' ')[0]}
              </h1>
              {employee?.puesto && (
                <p className="text-xs text-muted-foreground truncate">
                  {employee.puesto}{employee.sucursal ? ` · ${employee.sucursal}` : ''}
                </p>
              )}
            </div>
          </div>
          <Link
            to="/portal/attendance"
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary text-primary-foreground font-semibold px-5 h-12 text-sm shadow-lg shadow-primary/25 hover:bg-primary/90 active:scale-[0.98] transition-all w-full sm:w-auto shrink-0"
          >
            <ScanLine className="h-5 w-5 shrink-0" />
            <span className="truncate">Registrar asistencia</span>
          </Link>
        </div>
      </div>


      {/* Profile completion banner */}
      {employee && isProfileIncomplete(employee) && (
        <Card className="border-primary/30 bg-gradient-to-r from-primary/10 to-primary/5">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary/15 rounded-xl shrink-0">
                <AlertCircle className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="font-semibold text-foreground text-sm">Tu perfil está incompleto</p>
                <p className="text-xs text-muted-foreground">Completa tus datos y documentos en pocos pasos.</p>
              </div>
            </div>
            <button
              onClick={() => setWizardOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary text-primary-foreground font-semibold px-4 py-2 text-sm hover:bg-primary/90 transition-colors w-full sm:w-auto"
            >
              Completar ahora
            </button>
          </CardContent>
        </Card>
      )}

      {employee && employeeId && (
        <ProfileCompletionWizard
          open={wizardOpen}
          onOpenChange={handleWizardClose}
          employee={employee}
          employeeId={employeeId}
          onUpdated={fetchData}
        />
      )}

      {/* Weather */}
      {!isAdmin && !isHR && <WeatherWidget />}

      {employee?.es_lider_sucursal && <LeaderBranchSummary />}

      {/* Quincena progress */}
      {nextPayroll?.fecha_inicio && nextPayroll?.fecha_fin && (
        <QuincenaProgress
          fechaInicio={nextPayroll.fecha_inicio}
          fechaFin={nextPayroll.fecha_fin}
          periodo={nextPayroll.periodo}
        />
      )}

      {/* Vacation ring */}
      {vacationInfo && <VacationExpiryNotice cycles={vacationInfo.cycles} />}
      {vacationInfo && vacationInfo.days > 0 && (
        <VacationRing
          entitled={vacationInfo.days}
          used={vacationInfo.used}
          available={vacationInfo.available}
        />
      )}

      {/* Announcement carousel */}
      {announcements.length > 0 && <AnnouncementCarousel announcements={announcements} />}

      {/* Kudos feed */}
      {kudosEnabled && <KudosFeedCard />}


      {/* Quick stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {statCards.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label} className="overflow-hidden border-border/60 rounded-2xl">
              <CardContent className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                <div className={`p-2 sm:p-2.5 rounded-xl bg-gradient-to-br ${s.gradient} shrink-0 w-fit`}>
                  <Icon className={`h-5 w-5 ${s.iconColor}`} />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-[11px] text-muted-foreground uppercase tracking-wider font-medium leading-tight">{s.label}</p>
                  <p className="text-lg font-bold text-foreground truncate">{s.value}</p>
                  {s.sub && <p className="text-[11px] text-muted-foreground truncate">{s.sub}</p>}
                </div>
              </CardContent>
            </Card>

          );
        })}
      </div>

      {/* Desglose de nómina de la quincena */}
      {nextPayroll && (() => {
        const salarioBase = Number(nextPayroll.salario_quincenal_calculado);
        const bonoPuntualidad = employee?.bono_puntualidad ? Number(employee.bono_puntualidad) : 0;
        const bonoProductividad = employee?.bono_productividad ? Number(employee.bono_productividad) : 0;
        const isPuntualidadExcluido = nextPayroll.bono_puntualidad_excluido;
        const isProductividadExcluido = nextPayroll.bono_productividad_excluido;
        const puntualidadPct = nextPayroll.bono_puntualidad_descuento_pct ?? 100;
        const productividadPct = nextPayroll.bono_productividad_descuento_pct ?? 100;
        const bonoPuntFinal = isPuntualidadExcluido ? 0 : bonoPuntualidad * (puntualidadPct / 100);
        const bonoProdFinal = isProductividadExcluido ? 0 : bonoProductividad * (productividadPct / 100);

        // Determine if Q2 (bonuses paid in Q2)
        const isQ2 = nextPayroll.periodo?.includes('Q2') || nextPayroll.fecha_inicio?.substring(8, 10) === '16';
        const showBonos = bonoPuntualidad > 0 || bonoProductividad > 0;

        const totalBonos = Number(nextPayroll.bonos || 0);
        const totalDescuentos = Number(nextPayroll.descuentos || 0);
        const totalAdelantos = Number(nextPayroll.adelantos || 0);
        const totalPagar = Number(nextPayroll.total_pagar);

        // Build line items from novedades
        const positiveItems = novedades.filter(n => n.type === 'bono' || n.type === 'compensacion');
        const negativeItems = novedades.filter(n => n.type === 'adelanto' || n.type === 'descuento');

        return (
          <Card className="bento">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-primary" />
                  Tu próxima nómina — {nextPayroll.periodo}
                </CardTitle>
                <Link to="/portal/novedades" className="text-xs text-primary hover:underline font-medium">
                  Ver detalle →
                </Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-1">
              {/* Salario base */}
              <PayrollLine label="Salario quincenal" amount={salarioBase} />

              {/* Bonos */}
              {showBonos && bonoPuntualidad > 0 && (
                <PayrollLine
                  label={`Bono puntualidad${isPuntualidadExcluido ? ' (excluido)' : puntualidadPct < 100 ? ` (${puntualidadPct}%)` : ''}${!isQ2 ? ' (se paga en 2ª quincena)' : ''}`}
                  amount={isQ2 ? bonoPuntFinal : bonoPuntualidad}
                  positive
                  strikethrough={isPuntualidadExcluido}
                  muted={!isQ2}
                />
              )}
              {showBonos && bonoProductividad > 0 && (
                <PayrollLine
                  label={`Bono productividad${isProductividadExcluido ? ' (excluido)' : productividadPct < 100 ? ` (${productividadPct}%)` : ''}${!isQ2 ? ' (se paga en 2ª quincena)' : ''}`}
                  amount={isQ2 ? bonoProdFinal : bonoProductividad}
                  positive
                  strikethrough={isProductividadExcluido}
                  muted={!isQ2}
                />
              )}

              {/* Novedades positivas (bonos extra, compensaciones) */}
              {positiveItems.map((n, i) => (
                <PayrollLine key={`pos-${i}`} label={n.label} amount={n.monto} positive />
              ))}

              {/* Novedades negativas (adelantos, descuentos) */}
              {negativeItems.map((n, i) => (
                <PayrollLine key={`neg-${i}`} label={n.label} amount={n.monto} negative />
              ))}

              {/* Total */}
              <div className="flex items-center justify-between pt-3 mt-2 border-t border-border">
                <span className="text-sm font-bold text-foreground">Total a cobrar</span>
                <span className="text-lg font-bold text-primary">{formatCurrency(totalPagar)}</span>
              </div>
            </CardContent>
          </Card>
        );
      })()}

      {/* Compensación mensual */}
      {employee && (() => {
        const base = Number(employee.salario_mensual || 0);
        const bp = Number(employee.bono_puntualidad || 0);
        const bprod = Number(employee.bono_productividad || 0);
        const propinas = Number(employee.propinas_promedio || 0);
        const total = base + bp + bprod + propinas;
        const hasExtras = bp > 0 || bprod > 0 || propinas > 0;
        if (!hasExtras) return null;
        return (
          <Card className="bento">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Gift className="h-4 w-4 text-primary" />
                Mi compensación mensual
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
              <PayrollLine label="Salario base" amount={base} />
              {bp > 0 && <PayrollLine label="Bono puntualidad" amount={bp} positive />}
              {bprod > 0 && <PayrollLine label="Bono productividad" amount={bprod} positive />}
              {propinas > 0 && <PayrollLine label="Propinas promedio" amount={propinas} positive />}
              <div className="flex items-center justify-between pt-3 mt-2 border-t border-border">
                <span className="text-sm font-bold text-foreground">Total mensual estimado</span>
                <span className="text-lg font-bold text-primary">{formatCurrency(total)}</span>
              </div>
            </CardContent>
          </Card>
        );
      })()}

      {/* Recent notifications */}
      {recentRequests.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Bell className="h-4 w-4 text-primary" />
              Mis Solicitudes
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {recentRequests.map((r) => (
              <div key={r.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-muted/40 hover:bg-muted/60 transition-colors">
                {r.status === 'aprobado' ? (
                  <div className="p-1 rounded-full bg-primary/10"><Check className="h-3.5 w-3.5 text-primary" /></div>
                ) : r.status === 'rechazado' ? (
                  <div className="p-1 rounded-full bg-destructive/10"><X className="h-3.5 w-3.5 text-destructive" /></div>
                ) : (
                  <div className="p-1 rounded-full bg-warm/10"><Clock className="h-3.5 w-3.5 text-warm" /></div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {typeLabels[r.type] || r.type}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {r.status === 'pendiente' ? 'En revisión' : r.status === 'aprobado' ? 'Aprobada' : 'Rechazada'}
                    {r.reject_reason && ` — ${r.reject_reason}`}
                  </p>
                </div>
                <span className="text-[11px] text-muted-foreground shrink-0">
                  {safeFormat(r.created_at, 'dd/MM')}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Salary History */}
      {salaryHistory.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              Ajustes salariales
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {salaryHistory.map((sh) => {
              const isIncrease = Number(sh.salario_nuevo) >= Number(sh.salario_anterior);
              const diff = Number(sh.salario_nuevo) - Number(sh.salario_anterior);
              return (
                <div key={sh.id} className="flex items-center gap-3 p-3 rounded-xl bg-muted/40">
                  <div className={`p-1.5 rounded-full shrink-0 ${isIncrease ? 'bg-primary/10' : 'bg-destructive/10'}`}>
                    {isIncrease ? <TrendingUp className="h-3.5 w-3.5 text-primary" /> : <TrendingDown className="h-3.5 w-3.5 text-destructive" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm flex-wrap">
                      <span className="text-muted-foreground">{formatCurrency(Number(sh.salario_anterior))}</span>
                      <span className="text-muted-foreground">→</span>
                      <span className="font-semibold text-foreground">{formatCurrency(Number(sh.salario_nuevo))}</span>
                      <span className={`text-[10px] sm:text-xs font-medium ${isIncrease ? 'text-primary' : 'text-destructive'}`}>
                        ({isIncrease ? '+' : ''}{formatCurrency(diff)})
                      </span>
                    </div>
                    {sh.motivo && <p className="text-[11px] text-muted-foreground truncate mt-0.5">{sh.motivo}</p>}
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <span className="text-[11px] text-muted-foreground">
                        {safeFormat(sh.fecha, 'dd/MM/yyyy', 'T12:00:00')}
                      </span>
                      {sh.estado === 'aprobado' && (
                        <span className="text-[10px] font-medium text-primary bg-primary/10 px-1.5 py-0.5 rounded-full">Aprobado</span>
                      )}
                      {sh.estado === 'pendiente' && (
                        <span className="text-[10px] font-medium text-warm bg-warm/10 px-1.5 py-0.5 rounded-full">Pendiente</span>
                      )}
                      {sh.estado === 'rechazado' && (
                        <span className="text-[10px] font-medium text-destructive bg-destructive/10 px-1.5 py-0.5 rounded-full">Rechazado</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Employee info */}
      {employee && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-primary" />
              Mi información
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
              <InfoItem icon={Briefcase} label="Puesto" value={employee.puesto} />
              <InfoItem icon={MapPin} label="Sucursal" value={employee.sucursal} />
              <InfoItem icon={CalendarDays} label="Fecha de ingreso" value={format(new Date(employee.fecha_ingreso + 'T12:00:00'), 'dd/MM/yyyy')} />
              {employee.horario && <InfoItem icon={Clock} label="Horario" value={employee.horario} />}
              {employee.hora_entrada && <InfoItem icon={Clock} label="Entrada" value={employee.hora_entrada.slice(0, 5)} />}
              {employee.hora_salida && <InfoItem icon={Clock} label="Salida" value={employee.hora_salida.slice(0, 5)} />}
            </div>
          </CardContent>
        </Card>
      )}

    </div>
  );
};

const InfoItem = ({ icon: Icon, label, value }: { icon: any; label: string; value: string }) => (
  <div className="flex items-start gap-2">
    <Icon className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
    <div>
      <p className="text-[11px] text-muted-foreground uppercase tracking-wider">{label}</p>
      <p className="font-medium text-foreground">{value}</p>
    </div>
  </div>
);

const PayrollLine = ({ label, amount, positive, negative, strikethrough, muted }: {
  label: string; amount: number; positive?: boolean; negative?: boolean; strikethrough?: boolean; muted?: boolean;
}) => {
  const formatCurrency = (v: number) =>
    new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(v);
  return (
    <div className={`flex items-center justify-between py-1.5 px-2 rounded-lg bg-muted/40 gap-2 ${strikethrough ? 'opacity-50' : ''} ${muted ? 'opacity-50' : ''}`}>
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {negative ? (
          <TrendingDown className="h-3.5 w-3.5 text-destructive shrink-0" />
        ) : positive ? (
          <TrendingUp className="h-3.5 w-3.5 text-primary shrink-0" />
        ) : (
          <DollarSign className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        )}
        <span className={`text-xs sm:text-sm text-foreground truncate ${strikethrough ? 'line-through' : ''}`}>{label}</span>
      </div>
      <span className={`text-xs sm:text-sm font-semibold shrink-0 ${negative ? 'text-destructive' : positive ? 'text-primary' : 'text-foreground'}`}>
        {negative ? '-' : positive ? '+' : ''}{formatCurrency(amount)}
      </span>
    </div>
  );
};

export default PortalDashboard;
