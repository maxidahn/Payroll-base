import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { EmptyState } from '@/components/admin/EmptyState';
import { PageHeader } from '@/components/admin/PageHeader';
import { ImssComprobanteButton } from '@/components/ImssComprobanteButton';
import { openPrivateFile, privateFileUrl } from '@/lib/privateStorage';
import { useEffect, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { SCREEN_QUERY } from '@/lib/queryKeys';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { QuickSheet, QuickDetails, FilterChips } from '@/components/admin/QuickSheet';
import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { DeleteConfirmationDialog } from '@/components/DeleteConfirmationDialog';

import { ClipboardList, Check, X, Plane, DollarSign, CalendarOff, AlertTriangle, FileText, ExternalLink, Building2, RefreshCw, Download, Trash2, MoreHorizontal, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import CalendarTasks from '@/components/calendar/CalendarTasks';
import { useCalendarPending } from '@/lib/useCalendarPending';
import TicketApprovals from '@/components/tasks/TicketApprovals';
import { usePendingTicketsCount, ADMIN_PENDING_REQUESTS_KEY } from '@/lib/useAdminCounts';

interface EmployeeRequest {
  id: string;
  employee_id: string;
  type: 'vacation' | 'advance' | 'justified_absence' | 'schedule_change' | 'branch_transfer';
  status: string;
  details: any;
  file_url: string | null;
  reject_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  reviewed_by_name?: string;
  created_at: string;
  employee?: { nombre: string; apellido: string | null; sucursal: string };
}

const SUBTYPE_LABELS: Record<string, string> = {
  cambio_horario: 'Cambio de horario',
  llegada_tarde: 'Llegada tarde',
  salida_temprana: 'Salida temprana',
};

const TYPE_LABELS: Record<string, { label: string; icon: any; color: string }> = {
  vacation: { label: 'Vacaciones', icon: Plane, color: 'text-primary bg-primary/10' },
  advance: { label: 'Adelanto', icon: DollarSign, color: 'text-warm bg-warm/10' },
  justified_absence: { label: 'Falta Justificada', icon: CalendarOff, color: 'text-primary bg-primary/10' },
  schedule_change: { label: 'Cambio Horario', icon: ClipboardList, color: 'text-primary bg-primary/10' },
  branch_transfer: { label: 'Cambio Sucursal', icon: Building2, color: 'text-primary bg-primary/10' },
};

const getRequestDetails = (r: EmployeeRequest): string => {
  const d = r.details || {};
  switch (r.type) {
    case 'vacation':
      return `${d.fecha_inicio || ''} al ${d.fecha_fin || ''} (${d.dias || ''} días)`;
    case 'advance':
      return `$${d.monto || ''}`;
    case 'justified_absence': {
      const inicio = d.fecha_inicio || d.fecha || '';
      const fin = d.fecha_fin && d.fecha_fin !== inicio ? ` al ${d.fecha_fin}` : '';
      const sub = d.subtipo === 'licencia' ? 'Licencia' : d.subtipo === 'incapacidad' ? 'Incapacidad' : d.subtipo === 'falta' ? 'Falta justificada' : '';
      return `${sub ? sub + ' — ' : ''}${inicio}${fin} — ${d.motivo || ''}`;
    }
    case 'schedule_change':
      return `${SUBTYPE_LABELS[d.subtipo] || d.subtipo || ''} — ${d.fecha_inicio || ''}`;
    case 'branch_transfer':
      return `${d.sucursal_destino || ''} — ${d.fecha_inicio || ''}`;
    default:
      return '';
  }
};

const notifyRequestStatus = async (request: EmployeeRequest, status: 'aprobado' | 'rechazado', rejectReason?: string, approvalComment?: string) => {
  try {
    const typeLabel = TYPE_LABELS[request.type]?.label || request.type;
    await supabase.functions.invoke('notify-request-status', {
      body: {
        employee_id: request.employee_id,
        request_type: typeLabel,
        status,
        details: getRequestDetails(request),
        reject_reason: rejectReason,
        approval_comment: approvalComment,
      },
    });
  } catch (e) {
    console.error('Error sending status notification:', e);
  }
};

const PAGE_SIZE = 50;

const Tasks = () => {
  const { user, isAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  // Filtros en la URL: sobreviven a recargas y se pueden compartir
  const filter = (searchParams.get('estado') === 'all' ? 'all' : 'pendiente') as 'pendiente' | 'all';
  const typeFilter = searchParams.get('tipo') || 'all';
  const seccionParam = searchParams.get('seccion');
  const section = seccionParam === 'tickets' || seccionParam === 'calendario' ? seccionParam : 'solicitudes';
  const setSection = (v: 'tickets' | 'solicitudes' | 'calendario') => {
    const next = new URLSearchParams();
    if (v !== 'solicitudes') next.set('seccion', v);
    setSearchParams(next, { replace: true });
  };
  const { data: ticketsCount = 0 } = usePendingTicketsCount();
  const calendarCount = useCalendarPending(7).items.filter((i) => !i.done).length;

  const setFilter = (value: 'pendiente' | 'all') => {
    const next = new URLSearchParams(searchParams);
    if (value === 'pendiente') next.delete('estado');
    else next.set('estado', value);
    setSearchParams(next, { replace: true });
  };
  const setTypeFilter = (value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === 'all') next.delete('tipo');
    else next.set('tipo', value);
    setSearchParams(next, { replace: true });
  };

  const [rejectDialog, setRejectDialog] = useState<{ open: boolean; request: EmployeeRequest | null }>({ open: false, request: null });
  const [rejectReason, setRejectReason] = useState('');
  const [approveDialog, setApproveDialog] = useState<{ open: boolean; request: EmployeeRequest | null }>({ open: false, request: null });
  const [approveComment, setApproveComment] = useState('');
  const [processing, setProcessing] = useState<string | null>(null);
  const [deleteRequest, setDeleteRequest] = useState<EmployeeRequest | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const reduced = useReducedMotion();

  // Conteo de pendientes independiente de la paginación (para la insignia)
  const { data: pendingCount = 0 } = useQuery({
    ...SCREEN_QUERY, queryKey: ['admin', 'tasks', 'pending-count'],
    queryFn: async () => {
      const { count } = await supabase
        .from('employee_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pendiente');
      return count ?? 0;
    },
  });

  // Total exacto de "Ya resueltas" (no solo lo cargado), con el mismo filtro de tipo
  const { data: resolvedCount = null } = useQuery({
    ...SCREEN_QUERY, queryKey: ['admin', 'tasks', 'resolved-count', typeFilter],
    queryFn: async () => {
      let query = supabase
        .from('employee_requests')
        .select('id', { count: 'exact', head: true })
        .neq('status', 'pendiente');
      if (typeFilter !== 'all') query = query.eq('type', typeFilter);
      const { count, error } = await query;
      if (error) throw error;
      return count ?? 0;
    },
  });

  const fetchRequests = async (page: number) => {
    let query = supabase
      .from('employee_requests')
      .select('*, employees(id, nombre, apellido, sucursal)')
      .order('created_at', { ascending: false })
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

    if (filter === 'pendiente') {
      query = query.eq('status', 'pendiente');
    }
    if (typeFilter !== 'all') {
      query = query.eq('type', typeFilter);
    }

    const { data, error } = await query;
    if (error) {
      console.error('Error loading requests:', error);
      throw error;
    }

    const enriched = (data || []).map((r: any) => ({
      ...r,
      employee: r.employees || undefined,
    })) as EmployeeRequest[];

    // Resuelve el nombre de quien revisó/aprobó cada solicitud
    const reviewerIds = [...new Set(enriched.map(r => r.reviewed_by).filter(Boolean) as string[])];
    if (reviewerIds.length) {
      const { data: reviewers } = await supabase.rpc('get_reviewer_names', { _ids: reviewerIds });
      const nameByUser: Record<string, string> = Object.fromEntries((reviewers || []).map((r: any) => [r.user_id, r.nombre]));
      enriched.forEach((r: any) => {
        if (r.reviewed_by) r.reviewed_by_name = nameByUser[r.reviewed_by] || 'Administrador';
      });
    }
    return enriched;
  };

  const requestsQuery = useInfiniteQuery({
    ...SCREEN_QUERY, queryKey: ['admin', 'tasks', 'requests', filter, typeFilter],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => fetchRequests(pageParam),
    getNextPageParam: (lastPage, pages) => (lastPage.length === PAGE_SIZE ? pages.length : undefined),
  });
  useEffect(() => {
    if (requestsQuery.isError) toast.error('Error al cargar las solicitudes');
  }, [requestsQuery.isError, requestsQuery.errorUpdatedAt]);
  const requests: EmployeeRequest[] = requestsQuery.data?.pages.flat() ?? [];
  const loading = requestsQuery.isPending && !requestsQuery.isError;
  const loadingMore = requestsQuery.isFetchingNextPage;
  const hasMore = !!requestsQuery.hasNextPage;

  // Tras una escritura se invalidan las lecturas de Tareas y la insignia del menú
  const refreshTasks = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'tasks'] });
    queryClient.invalidateQueries({ queryKey: ADMIN_PENDING_REQUESTS_KEY });
  };

  const loadMore = () => {
    void requestsQuery.fetchNextPage();
  };

  const handleApprove = async (request: EmployeeRequest, comment?: string) => {
    setProcessing(request.id);
    try {
      // Update request status
      const { error } = await supabase
        .from('employee_requests')
        .update({
          status: 'aprobado',
          reviewed_by: user?.id,
          reviewed_at: new Date().toISOString(),
          approval_comment: comment?.trim() ? comment.trim() : null,
        } as any)
        .eq('id', request.id);

      if (error) throw error;

      // Execute side effects based on type
      if (request.type === 'vacation') {
        // Create actual vacation record
        const { error: vacError } = await supabase.from('vacations').insert({
          employee_id: request.employee_id,
          fecha_inicio: request.details.fecha_inicio,
          fecha_fin: request.details.fecha_fin,
          dias: request.details.dias,
          comentarios: request.details.comentarios || null,
          estado: 'aprobado',
          aprobado_por: user?.id,
          aprobado_at: new Date().toISOString(),
        });
        if (vacError) console.error('Error creating vacation:', vacError);

        // Create prima vacacional bonus (25% of vacation days)
        const { data: empData } = await supabase
          .from('employees')
          .select('salario_mensual')
          .eq('id', request.employee_id)
          .single();
        if (empData?.salario_mensual) {
          const salarioDiario = Number(empData.salario_mensual) / 30;
          const primaVacacional = Math.round(salarioDiario * request.details.dias * 0.25);
          if (primaVacacional > 0) {
            await supabase.from('bonuses').insert({
              employee_id: request.employee_id,
              monto: primaVacacional,
              concepto: `[VACACIONES] Prima vacacional (${request.details.dias} días)`,
              fecha: request.details.fecha_inicio,
              aplicado: false,
              created_by: user?.id,
            });
            await supabase.functions.invoke('update-payroll-after-change', {
              body: { changeType: 'bonus', employeeId: request.employee_id, changeDate: request.details.fecha_inicio },
            });
          }
        }

        // Restore worked days affected by vacation dates
        await supabase.functions.invoke('update-payroll-after-change', {
          body: { changeType: 'vacation_approved', employeeId: request.employee_id, changeDate: request.details.fecha_inicio },
        });
        if (request.details.fecha_fin && request.details.fecha_fin !== request.details.fecha_inicio) {
          await supabase.functions.invoke('update-payroll-after-change', {
            body: { changeType: 'vacation_approved', employeeId: request.employee_id, changeDate: request.details.fecha_fin },
          });
        }
      } else if (request.type === 'advance') {
        const monto = request.details.monto;
        const motivo = request.details.motivo || null;
        const cuotas = parseInt(request.details.cuotas) || 1;

        // Create the advance record (full amount)
        const { error: advError } = await supabase.from('advances').insert({
          employee_id: request.employee_id,
          monto,
          motivo: cuotas > 1 ? `${motivo || ''} [${cuotas} cuotas]`.trim() : motivo,
          created_by: user?.id,
        });
        if (advError) console.error('Error creating advance:', advError);

        // La(s) cuota(s) se descuenta(n) a partir de la quincena siguiente (los adelantos
        // en efectivo nunca se restan de la quincena en curso). Con 1 cuota se genera
        // automáticamente el descuento de la quincena siguiente.
        if (cuotas >= 1) {
          const montoPorCuota = Math.round((monto / cuotas) * 100) / 100;
          const now = new Date();
          const deductions = [];

          for (let i = 0; i < cuotas; i++) {
            // Calculate future period date
            const date = new Date(now);
            const day = date.getDate();
            let targetQuincena = day <= 15 ? 1 : 2;
            let targetMonth = date.getMonth();
            let targetYear = date.getFullYear();

            // Cuota 1 cae en la quincena SIGUIENTE (nunca en la quincena en curso)
            for (let j = 0; j <= i; j++) {
              if (targetQuincena === 1) {
                targetQuincena = 2;
              } else {
                targetQuincena = 1;
                targetMonth++;
                if (targetMonth > 11) {
                  targetMonth = 0;
                  targetYear++;
                }
              }
            }

            const targetDay = targetQuincena === 1 ? 1 : 16;
            const periodDate = new Date(targetYear, targetMonth, targetDay);

            const isLast = i === cuotas - 1;
            const montoAjustado = isLast ? monto - (montoPorCuota * (cuotas - 1)) : montoPorCuota;

            deductions.push({
              employee_id: request.employee_id,
              monto: montoAjustado,
              concepto: `Descuento adelanto ${motivo || ''} [Cuota ${i + 1}/${cuotas}]`.trim(),
              fecha: format(periodDate, 'yyyy-MM-dd'),
              created_by: user?.id,
            });
          }

          const { error: dedError } = await supabase.from('deductions').insert(deductions);
          if (dedError) console.error('Error creating deductions:', dedError);
        }
      } else if (request.type === 'schedule_change') {
        // Recalculate late arrivals & early departures for affected dates
        try {
          const details = request.details;
          const affectedDates: string[] = [];

          // Determine affected date range
          if (details.fecha) {
            affectedDates.push(details.fecha);
          } else if (details.fecha_inicio) {
            const start = new Date(details.fecha_inicio + 'T12:00:00');
            const end = new Date((details.fecha_fin || details.fecha_inicio) + 'T12:00:00');
            for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
              affectedDates.push(d.toISOString().split('T')[0]);
            }
          }

          if (affectedDates.length > 0) {
            // Fetch tolerance
            let toleranciaMinutos = 15;
            const { data: tolConfig } = await supabase
              .from('configuraciones')
              .select('valor')
              .eq('clave', 'tolerancia_entrada_minutos')
              .single();
            if (tolConfig?.valor) {
              toleranciaMinutos = parseInt(tolConfig.valor, 10) || 15;
            }

            for (const dateStr of affectedDates) {
              // Check late entrada records for this date
              if (details.hora_entrada) {
                const { data: lateRecords } = await supabase
                  .from('attendance_records')
                  .select('id, recorded_at, employee_id')
                  .eq('employee_id', request.employee_id)
                  .eq('type', 'entrada')
                  .eq('is_late', true)
                  .gte('recorded_at', `${dateStr}T00:00:00`)
                  .lte('recorded_at', `${dateStr}T23:59:59`);

                if (lateRecords && lateRecords.length > 0) {
                  const [schedH, schedM] = details.hora_entrada.split(':').map(Number);

                  for (const rec of lateRecords) {
                    const recordTime = new Date(rec.recorded_at);
                    // Build scheduled time in Mexico timezone (UTC-6)
                    const mexicoOffset = -6 * 60;
                    const mexicoTime = new Date(recordTime.getTime() + (mexicoOffset * 60 * 1000 + recordTime.getTimezoneOffset() * 60 * 1000));
                    const arrivalMinutes = mexicoTime.getHours() * 60 + mexicoTime.getMinutes();
                    const scheduledMinutes = schedH * 60 + schedM;

                    // If arrival is within new schedule + tolerance, it's no longer late
                    if (arrivalMinutes <= scheduledMinutes + toleranciaMinutos) {
                      await supabase
                        .from('attendance_records')
                        .update({ is_late: false })
                        .eq('id', rec.id);
                    }
                  }
                }
              }

              // Check early departure records for this date
              if (details.hora_salida) {
                const { data: earlyRecords } = await supabase
                  .from('attendance_records')
                  .select('id, recorded_at')
                  .eq('employee_id', request.employee_id)
                  .eq('type', 'salida')
                  .eq('is_early_departure', true)
                  .gte('recorded_at', `${dateStr}T00:00:00`)
                  .lte('recorded_at', `${dateStr}T23:59:59`);

                if (earlyRecords && earlyRecords.length > 0) {
                  const [exitH, exitM] = details.hora_salida.split(':').map(Number);

                  for (const rec of earlyRecords) {
                    const recordTime = new Date(rec.recorded_at);
                    const mexicoOffset = -6 * 60;
                    const mexicoTime = new Date(recordTime.getTime() + (mexicoOffset * 60 * 1000 + recordTime.getTimezoneOffset() * 60 * 1000));
                    const departureMinutes = mexicoTime.getHours() * 60 + mexicoTime.getMinutes();
                    const scheduledExitMinutes = exitH * 60 + exitM;

                    // If departure is at or after new scheduled exit (minus tolerance), it's no longer early
                    if (departureMinutes >= scheduledExitMinutes - toleranciaMinutos) {
                      await supabase
                        .from('attendance_records')
                        .update({ is_early_departure: false })
                        .eq('id', rec.id);
                    }
                  }
                }
              }
            }

            // Determine which months were affected by the date range
            const affectedMonths = new Set<string>();
            for (const d of affectedDates) {
              affectedMonths.add(d.substring(0, 7)); // "YYYY-MM"
            }

            // For each affected month, check if there are remaining incidents
            for (const monthPrefix of affectedMonths) {
              const [y, m] = monthPrefix.split('-').map(Number);
              const monthStart = `${monthPrefix}-01`;
              const monthEnd = `${monthPrefix}-${new Date(y, m, 0).getDate()}`;

              const [{ data: remainingLate }, { data: remainingEarly }, { data: remainingAbsences }] = await Promise.all([
                supabase
                  .from('attendance_records')
                  .select('id')
                  .eq('employee_id', request.employee_id)
                  .eq('type', 'entrada')
                  .eq('is_late', true)
                  .gte('recorded_at', `${monthStart}T00:00:00`)
                  .lte('recorded_at', `${monthEnd}T23:59:59`),
                supabase
                  .from('attendance_records')
                  .select('id')
                  .eq('employee_id', request.employee_id)
                  .eq('type', 'salida')
                  .eq('is_early_departure', true)
                  .gte('recorded_at', `${monthStart}T00:00:00`)
                  .lte('recorded_at', `${monthEnd}T23:59:59`),
                supabase
                  .from('attendance_records')
                  .select('id')
                  .eq('employee_id', request.employee_id)
                  .eq('type', 'ausencia')
                  .gte('recorded_at', `${monthStart}T00:00:00`)
                  .lte('recorded_at', `${monthEnd}T23:59:59`),
              ]);

              const noMoreIncidents = (!remainingLate || remainingLate.length === 0) && (!remainingEarly || remainingEarly.length === 0) && (!remainingAbsences || remainingAbsences.length === 0);

              if (noMoreIncidents) {
                const { data: payrolls } = await supabase
                  .from('payroll')
                  .select('id, periodo, fecha_inicio')
                  .eq('employee_id', request.employee_id)
                  .eq('pagado', false)
                  .like('periodo', `${monthPrefix}%`)
                  .eq('bono_puntualidad_excluido', true);

                if (payrolls && payrolls.length > 0) {
                  for (const p of payrolls) {
                    await supabase
                      .from('payroll')
                      .update({
                        bono_puntualidad_excluido: false,
                        bono_puntualidad_descuento_pct: 100,
                        bono_puntualidad_comentario: null,
                        bono_puntualidad_override_manual: true,
                      })
                      .eq('id', p.id);
                  }

                  // Trigger full payroll recalculation so total_pagar is updated
                  const recalcPromises = payrolls.map(p =>
                    supabase.functions.invoke('update-payroll-after-change', {
                      body: {
                        changeType: 'bonus',
                        employeeId: request.employee_id,
                        changeDate: p.fecha_inicio,
                      },
                    })
                  );
                  await Promise.all(recalcPromises);

                  console.log(`Reversed bonus exclusion and recalculated payroll for employee ${request.employee_id} (month: ${monthPrefix})`);
                }
              }
            }
          }
        } catch (schedErr) {
          console.error('Error recalculating attendance after schedule change:', schedErr);
        }
      }
      // justified_absence approved = no penalty, just recorded

      toast.success('Solicitud aprobada');
      notifyRequestStatus(request, 'aprobado', undefined, comment?.trim() || undefined);
      refreshTasks();
    } catch (error) {
      toast.error('Error al aprobar la solicitud');
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async () => {
    const request = rejectDialog.request;
    if (!request) return;

    setProcessing(request.id);
    try {
      const { error } = await supabase
        .from('employee_requests')
        .update({
          status: 'rechazado',
          reviewed_by: user?.id,
          reviewed_at: new Date().toISOString(),
          reject_reason: rejectReason || 'Sin motivo especificado',
        })
        .eq('id', request.id);

      if (error) throw error;

      // If rejecting a justified_absence, it becomes unjustified
      if (request.type === 'justified_absence') {
        // Check how many unjustified absences this month
        const absenceDate = new Date(request.details.fecha_inicio || request.details.fecha);
        const monthStart = new Date(absenceDate.getFullYear(), absenceDate.getMonth(), 1).toISOString().split('T')[0];
        const monthEnd = new Date(absenceDate.getFullYear(), absenceDate.getMonth() + 1, 0).toISOString().split('T')[0];

        const { count } = await supabase
          .from('employee_requests')
          .select('*', { count: 'exact', head: true })
          .eq('employee_id', request.employee_id)
          .eq('type', 'justified_absence')
          .eq('status', 'rechazado')
          .gte('created_at', monthStart)
          .lte('created_at', monthEnd + 'T23:59:59');

        const totalUnjustified = (count || 0);

        if (totalUnjustified >= 3) {
          toast.warning(
            `⚠️ ¡ALERTA! ${request.employee?.nombre} ${request.employee?.apellido || ''} acumula ${totalUnjustified} faltas injustificadas este mes. Esto puede ser motivo de rescisión.`,
            { duration: 10000 }
          );
        }
      }

      toast.success('Solicitud rechazada');
      notifyRequestStatus(request, 'rechazado', rejectReason || 'Sin motivo especificado');
      setRejectDialog({ open: false, request: null });
      setRejectReason('');
      refreshTasks();
    } catch (error) {
      toast.error('Error al rechazar la solicitud');
    } finally {
      setProcessing(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteRequest || !isAdmin || deleting) return;
    setDeleting(true);
    try {
      const { data, error } = await supabase
        .from('employee_requests')
        .delete()
        .eq('id', deleteRequest.id)
        .select('id')
        .single();
      if (error || !data) throw error || new Error('No se eliminó la solicitud');
      refreshTasks();
      setDeleteRequest(null);
      toast.success('Tarea eliminada');
    } catch {
      toast.error('No se pudo eliminar la tarea. Intenta de nuevo.');
    } finally {
      setDeleting(false);
    }
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(amount);

  const renderRequestDetail = (r: EmployeeRequest) => {
    switch (r.type) {
      case 'vacation':
        return (
          <div className="text-sm text-muted-foreground space-y-0.5">
            <p>{r.details?.fecha_inicio && format(new Date(r.details.fecha_inicio + 'T12:00:00'), 'dd/MM/yyyy')} — {r.details?.fecha_fin && format(new Date(r.details.fecha_fin + 'T12:00:00'), 'dd/MM/yyyy')}</p>
            <p>{r.details?.dias} día(s)</p>
            {r.details?.comentarios && <p className="italic">{r.details.comentarios}</p>}
          </div>
        );
      case 'advance':
        return (
          <div className="text-sm text-muted-foreground space-y-0.5">
            <p className="font-semibold text-foreground">{formatCurrency(r.details?.monto || 0)}</p>
            {r.details?.motivo && <p className="italic">{r.details.motivo}</p>}
            {r.details?.cuotas > 1 && (
              <p className="text-xs">Descuento en {r.details.cuotas} quincenas ({formatCurrency((r.details.monto || 0) / r.details.cuotas)} c/u)</p>
            )}
          </div>
        );
      case 'justified_absence': {
        const inicio = r.details?.fecha_inicio || r.details?.fecha;
        const fin = r.details?.fecha_fin;
        const sub = r.details?.subtipo === 'licencia' ? 'Licencia' : r.details?.subtipo === 'incapacidad' ? 'Incapacidad' : r.details?.subtipo === 'falta' ? 'Falta justificada' : null;
        return (
          <div className="text-sm text-muted-foreground space-y-0.5">
            {sub && <Badge variant="outline" className="text-xs">{sub}</Badge>}
            <p>
              {inicio && format(new Date(inicio + 'T12:00:00'), 'dd/MM/yyyy')}
              {fin && fin !== inicio && ` — ${format(new Date(fin + 'T12:00:00'), 'dd/MM/yyyy')}`}
              {r.details?.dias > 1 && ` (${r.details.dias} días)`}
            </p>
            <p className="italic">{r.details?.motivo}</p>
            {r.file_url ? (
              <div className="flex flex-wrap gap-2 mt-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 border-primary/30 text-primary hover:bg-primary/10 admin-touch"
                  onClick={() => openPrivateFile(r.file_url, 'absence_documents')}
                >
                  <FileText className="h-4 w-4" />
                  Ver justificante
                  <ExternalLink className="h-3 w-3" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 admin-touch"
                  onClick={async () => {
                    try {
                      const signedUrl = await privateFileUrl(r.file_url, 'absence_documents');
                      if (!signedUrl) throw new Error('Archivo no disponible');
                      const res = await fetch(signedUrl);
                      if (!res.ok) throw new Error('Archivo no disponible');
                      const blob = await res.blob();
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      const urlName = r.file_url?.split('/').pop()?.split('?')[0] || 'justificante';
                      a.download = `justificante_${r.employee?.nombre || ''}_${urlName}`;
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      URL.revokeObjectURL(url);
                    } catch {
                      await openPrivateFile(r.file_url, 'absence_documents');
                    }
                  }}
                >
                  <Download className="h-4 w-4" />
                  Descargar
                </Button>
              </div>
            ) : (
              <Badge variant="outline" className="mt-1 gap-1 text-xs text-muted-foreground border-dashed">
                <FileText className="h-3 w-3" />
                Sin justificante adjunto
              </Badge>
            )}
          </div>
        );
      }
      case 'schedule_change':
        return (
          <div className="text-sm text-muted-foreground space-y-0.5">
            <div className="flex items-center gap-2">
              <p>{r.details?.fecha && format(new Date(r.details.fecha + 'T12:00:00'), 'dd/MM/yyyy')}</p>
              <Badge variant="outline" className="text-xs">{SUBTYPE_LABELS[r.details?.subtype] || r.details?.subtype}</Badge>
            </div>
            {r.details?.hora_entrada && <p>Entrada: {r.details.hora_entrada}</p>}
            {r.details?.hora_salida && <p>Salida: {r.details.hora_salida}</p>}
            <p className="italic">{r.details?.motivo}</p>
          </div>
        );
      case 'branch_transfer':
        return (
          <div className="text-sm text-muted-foreground space-y-0.5">
            <div className="flex items-center gap-2">
              <p>
                {r.details?.fecha_inicio && format(new Date(r.details.fecha_inicio + 'T12:00:00'), 'dd/MM/yyyy')}
                {r.details?.fecha_fin && ` — ${format(new Date(r.details.fecha_fin + 'T12:00:00'), 'dd/MM/yyyy')}`}
              </p>
              <Badge variant="outline" className="text-xs">→ {r.details?.sucursal_destino}</Badge>
            </div>
            <p className="italic">{r.details?.motivo}</p>
          </div>
        );
    }
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case 'aprobado': return <StatusIndicator tone="primary">Aprobado</StatusIndicator>;
      case 'rechazado': return <StatusIndicator tone="destructive">Rechazado</StatusIndicator>;
      default: return <StatusIndicator tone="warm">Pendiente</StatusIndicator>;
    }
  };

  // El filtro de tipo y estado ya se aplica en la base de datos; "Ya resueltas" oculta las pendientes cargadas
  const visibleRequests = filter === 'all' ? requests.filter(r => r.status !== 'pendiente') : requests;
  const selected = requests.find(r => r.id === selectedId) || null;

  const openApprove = (r: EmployeeRequest) => { setApproveDialog({ open: true, request: r }); setApproveComment(''); };
  const openReject = (r: EmployeeRequest) => { setRejectDialog({ open: true, request: r }); setRejectReason(''); };

  const requestActions = (r: EmployeeRequest, inSheet = false, hideStatus = false) => (
    <div className={inSheet ? 'mt-6 flex flex-col gap-3' : 'flex shrink-0 items-center gap-2'} onClick={e => e.stopPropagation()}>
      {r.status === 'pendiente' ? <>
        <Button className={inSheet ? 'min-h-11 rounded-lg' : 'min-h-11 flex-1 rounded-lg lg:min-h-9 lg:flex-none'} size="sm" onClick={() => { setSelectedId(null); openApprove(r); }} disabled={processing === r.id}>
          <Check className="mr-1 h-4 w-4" />Aprobar
        </Button>
        <Button className={inSheet ? 'min-h-11 rounded-lg' : 'min-h-11 flex-1 rounded-lg lg:min-h-9 lg:flex-none'} size="sm" variant="outline" onClick={() => { setSelectedId(null); openReject(r); }} disabled={processing === r.id}>
          <X className="mr-1 h-4 w-4" />Rechazar
        </Button>
      </> : !inSheet && !hideStatus && statusBadge(r.status)}
      {isAdmin && (inSheet
        ? <Button variant="outline" className="min-h-11 rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={processing !== null || deleting} onClick={() => { setSelectedId(null); setDeleteRequest(r); }}><Trash2 className="mr-1 h-4 w-4" />Eliminar tarea</Button>
        : <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-lg lg:h-9 lg:w-9" aria-label={`Más acciones para ${r.employee?.nombre || 'empleado'}`}><MoreHorizontal className="h-4 w-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="rounded-xl shadow-elev-lg">
              <DropdownMenuItem className="min-h-11 text-destructive focus:text-destructive lg:min-h-9" disabled={processing !== null || deleting} onSelect={() => setDeleteRequest(r)}>
                <Trash2 className="mr-2 h-4 w-4" />Eliminar tarea
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>)}
    </div>
  );

  const age = (iso: string) => formatDistanceToNow(new Date(iso), { addSuffix: true, locale: es });

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader title={<>Tareas</>} description={<>Solicitudes de empleados por revisar</>} leading={<><ClipboardList className="h-8 w-8 text-primary" /></>} />

      <div className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        <div className="inline-flex gap-1 rounded-xl border border-border bg-muted/40 p-1">
          {([['solicitudes', 'Solicitudes', 0], ['tickets', 'Tickets por aprobar', ticketsCount], ['calendario', 'Calendario', calendarCount]] as const).map(([k, label, n]) => (
            <button key={k} type="button" onClick={() => setSection(k)} aria-pressed={section === k}
              className={`flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-[13px] font-medium transition-colors lg:min-h-9 ${section === k ? 'bg-background text-foreground shadow-elev-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              {label}
              {n > 0 && <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-semibold tabular-nums text-destructive-foreground">{n}</span>}
            </button>
          ))}
        </div>
      </div>

      {section === 'calendario' ? <CalendarTasks /> : section === 'tickets' ? <TicketApprovals /> : (<>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="grid flex-1 grid-cols-2 gap-1 rounded-xl border border-border bg-muted/40 p-1 lg:inline-flex lg:flex-none">
            {([['pendiente', 'Requieren tu decisión', pendingCount], ['all', 'Ya resueltas', resolvedCount]] as const).map(([k, label, n]) => (
              <button key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-[13px] font-medium transition-colors lg:min-h-9 ${filter === k ? 'bg-background text-foreground shadow-elev-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                <span className="text-center leading-tight">{label}</span>
                {n !== null && n > 0 && <motion.span key={n} initial={reduced ? false : { scale: 0.6 }} animate={{ scale: 1 }} className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums ${k === 'pendiente' ? 'bg-destructive text-destructive-foreground' : 'bg-muted text-muted-foreground'}`}>{n}</motion.span>}
              </button>
            ))}
          </div>
          <Button variant="outline" size="icon" onClick={refreshTasks} className="h-11 w-11 shrink-0 rounded-lg lg:hidden" aria-label="Actualizar">
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={refreshTasks} className="ml-auto hidden rounded-lg lg:inline-flex">
            <RefreshCw className="mr-1 h-4 w-4" />Actualizar
          </Button>
        </div>
        <FilterChips label="Tipo de solicitud" value={typeFilter} onChange={setTypeFilter}
          options={[{ value: 'all', label: 'Todos los tipos' }, ...Object.entries(TYPE_LABELS).map(([value, info]) => ({ value, label: info.label }))]} />
      </div>

      {loading ? (
        <PageSkeleton rows={4} />
      ) : visibleRequests.length === 0 ? (
        <Card className="rounded-xl shadow-elev-sm">
          {filter === 'pendiente'
            ? <EmptyState icon={CheckCircle2} title="Todo al día" text="No hay solicitudes que requieran tu decisión." />
            : <EmptyState icon={ClipboardList} text="No hay solicitudes resueltas" />}
        </Card>
      ) : (
        <div className="space-y-3 lg:space-y-0 lg:overflow-hidden lg:rounded-xl lg:border lg:border-border lg:bg-card lg:shadow-elev-sm">
          <AnimatePresence initial={false}>
          {visibleRequests.map(r => {
            const typeInfo = TYPE_LABELS[r.type] || TYPE_LABELS.vacation;
            const Icon = typeInfo.icon;
            return (
              <motion.div key={r.id} layout={!reduced}
                exit={reduced ? { opacity: 0 } : { opacity: 0, x: 40, height: 0, transition: { duration: 0.22 } }}
                className="overflow-hidden">
                <div role="button" tabIndex={0} aria-label={`Ver detalle de ${typeInfo.label} de ${r.employee?.nombre || ''} ${r.employee?.apellido || ''}`.trim()}
                  onClick={() => setSelectedId(r.id)}
                  onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSelectedId(r.id); } }}
                  className="flex cursor-pointer flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-elev-sm transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:flex-row lg:items-center lg:rounded-none lg:border-0 lg:border-b lg:py-3 lg:shadow-none">
                  <div className="flex min-w-0 flex-1 gap-3">
                    <div className={`h-fit shrink-0 rounded-lg p-2 ${typeInfo.color}`}><Icon className="h-5 w-5" /></div>
                    <div className="min-w-0 flex-1 space-y-0.5 break-words">
                      <p className="text-xs font-medium text-muted-foreground">{typeInfo.label} · <span className="tabular-nums">{age(r.created_at)}</span></p>
                      <p className="font-semibold text-foreground">{r.employee?.nombre} {r.employee?.apellido || ''}</p>
                      <p className="line-clamp-2 text-sm text-muted-foreground">
                        {getRequestDetails(r).replace(/\$(\d+(\.\d+)?)/, (_, n) => formatCurrency(Number(n)))}
                        {r.employee?.sucursal && <> · {r.employee.sucursal}</>}
                      </p>
                      {r.status !== 'pendiente' && <div className="pt-1 lg:hidden">{statusBadge(r.status)}</div>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 lg:justify-end">
                    {r.status === 'pendiente' ? requestActions(r) : <>
                      <span className="hidden lg:inline">{statusBadge(r.status)}</span>
                      {isAdmin && <div className="ml-auto lg:ml-0">{requestActions(r, false, true)}</div>}
                    </>}
                  </div>
                </div>
              </motion.div>
            );
          })}
          </AnimatePresence>
          {hasMore && (
            <div className="flex justify-center pt-2 lg:py-3">
              <Button className="min-h-11 rounded-lg" variant="outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? 'Cargando…' : 'Cargar más solicitudes'}
              </Button>
            </div>
          )}
        </div>
      )}

      <QuickSheet open={selected !== null} onClose={() => setSelectedId(null)}
        title={selected ? `${selected.employee?.nombre || ''} ${selected.employee?.apellido || ''}`.trim() : ''}
        description={selected ? `${(TYPE_LABELS[selected.type] || TYPE_LABELS.vacation).label} · ${selected.employee?.sucursal || 'Sin sucursal'}` : undefined}>
        {selected && <>
          <QuickDetails items={[
            ['Estado', statusBadge(selected.status)],
            ['Solicitada', <span className="tabular-nums">{format(new Date(selected.created_at), 'dd/MM/yyyy HH:mm')} ({age(selected.created_at)})</span>],
            ...(selected.status !== 'pendiente' && selected.reviewed_by_name ? [[selected.status === 'rechazado' ? 'Rechazó' : 'Aprobó', selected.reviewed_by_name]] as [string, string][] : []),
            ...(selected.reject_reason ? [['Motivo rechazo', <span className="text-destructive">{selected.reject_reason}</span>]] as [string, JSX.Element][] : []),
          ]} />
          <div className="mt-4 space-y-2">{renderRequestDetail(selected)}<ImssComprobanteButton path={(selected.details as any)?.comprobante_path} /></div>
          {requestActions(selected, true)}
        </>}
      </QuickSheet>

      <DeleteConfirmationDialog
        open={deleteRequest !== null}
        onOpenChange={(open) => { if (!open) setDeleteRequest(null); }}
        title="Eliminar tarea"
        description={`¿Eliminar la solicitud de ${deleteRequest?.employee?.nombre || 'este empleado'} ${deleteRequest?.employee?.apellido || ''}? Esta acción no se puede deshacer. Solo elimina la solicitud; no revierte vacaciones, préstamos ni cambios ya aplicados.`}
        onConfirm={handleDelete}
        loading={deleting}
      />

      {/* Reject dialog */}
      <Dialog open={rejectDialog.open} onOpenChange={(open) => setRejectDialog({ open, request: open ? rejectDialog.request : null })}>
        <DialogContent className="rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Rechazar solicitud
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {rejectDialog.request?.type === 'justified_absence' && (
              <div className="p-3 bg-warm/10 rounded-lg text-sm text-warm">
                <p className="font-medium">⚠️ Al rechazar esta falta justificada:</p>
                <ul className="list-disc list-inside mt-1 space-y-0.5">
                  <li>Se contará como falta injustificada</li>
                  <li>A la 3ª falta injustificada del mes se generará una alerta</li>
                </ul>
              </div>
            )}
            <div className="space-y-2">
              <label className="text-sm font-medium">Motivo del rechazo</label>
              <Textarea className="admin-field rounded-lg"
                value={rejectReason}
                onChange={e => setRejectReason(e.target.value)}
                placeholder="Explica el motivo del rechazo..."
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setRejectDialog({ open: false, request: null })}>
                Cancelar
              </Button>
              <Button className="admin-touch rounded-lg" variant="destructive" onClick={handleReject} disabled={processing !== null}>
                {processing ? 'Rechazando...' : 'Confirmar rechazo'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Approve dialog */}
      <Dialog open={approveDialog.open} onOpenChange={(open) => setApproveDialog({ open, request: open ? approveDialog.request : null })}>
        <DialogContent className="rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Check className="h-5 w-5 text-primary" />
              Aprobar solicitud
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Comentario (opcional)</label>
              <Textarea className="admin-field rounded-lg"
                value={approveComment}
                onChange={e => setApproveComment(e.target.value)}
                placeholder="Ej: Aprobado, recuerda entregar pendientes antes de salir."
                rows={3}
              />
              <p className="text-[11px] text-muted-foreground">📩 Esto lo ve el empleado</p>
            </div>
            <div className="flex gap-2 justify-end">
              <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setApproveDialog({ open: false, request: null })}>
                Cancelar
              </Button>
              <Button className="admin-touch rounded-lg"
                onClick={async () => {
                  const req = approveDialog.request;
                  if (!req) return;
                  setApproveDialog({ open: false, request: null });
                  await handleApprove(req, approveComment);
                }}
                disabled={processing !== null}
              >
                {processing ? 'Aprobando...' : 'Confirmar aprobación'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      </>)}
    </div>
  );
};

export default Tasks;
