import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Check, X, Clock, Bell, Plane, DollarSign, CalendarOff, CalendarClock, FileText } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useUnreadRequests } from '@/hooks/useUnreadRequests';
import { motion } from 'framer-motion';

const typeConfig: Record<string, { label: string; icon: any; color: string }> = {
  vacation: { label: 'Vacaciones', icon: Plane, color: 'text-blue-600' },
  advance: { label: 'Adelanto de nómina', icon: DollarSign, color: 'text-amber-600' },
  justified_absence: { label: 'Licencia / Falta justificada', icon: CalendarOff, color: 'text-purple-600' },
  schedule_change: { label: 'Cambio de horario', icon: CalendarClock, color: 'text-teal-600' },
};

const statusConfig: Record<string, { label: string; icon: any; bg: string; text: string; border: string }> = {
  aprobado: {
    label: 'Aprobada',
    icon: Check,
    bg: 'bg-primary/10',
    text: 'text-primary',
    border: 'border-primary/15',
  },
  rechazado: {
    label: 'Rechazada',
    icon: X,
    bg: 'bg-destructive/10',
    text: 'text-destructive',
    border: 'border-destructive/15',
  },
  pendiente: {
    label: 'En revisión',
    icon: Clock,
    bg: 'bg-amber-500/10',
    text: 'text-amber-600',
    border: 'border-amber-500/15',
  },
};

const PortalMessages = () => {
  const { employeeId } = useAuth();
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { markAsRead } = useUnreadRequests();

  const fetchRequests = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    const { data } = await supabase
      .from('employee_requests')
      .select('id, type, status, details, reject_reason, reviewed_at, created_at')
      .eq('employee_id', employeeId)
      .order('created_at', { ascending: false })
      .limit(50);
    setRequests(data || []);
    setLoading(false);
  }, [employeeId]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  // Mark notifications as read when visiting this page
  useEffect(() => {
    markAsRead();
  }, [markAsRead]);

  const reviewedRequests = requests.filter(r => r.status !== 'pendiente');
  const pendingRequests = requests.filter(r => r.status === 'pendiente');

  const renderRequest = (r: any, i: number) => {
    const type = typeConfig[r.type] || { label: r.type, icon: FileText, color: 'text-muted-foreground' };
    const status = statusConfig[r.status] || statusConfig.pendiente;
    const TypeIcon = type.icon;
    const StatusIcon = status.icon;
    const isNew = r.reviewed_at && (Date.now() - new Date(r.reviewed_at).getTime()) < 24 * 60 * 60 * 1000;

    return (
      <motion.div
        key={r.id}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: i * 0.03, duration: 0.3 }}
      >
        <Card className={`border-border/50 ${status.border} overflow-hidden transition-all hover:shadow-sm`}>
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              {/* Status icon */}
              <div className={`p-2 rounded-xl ${status.bg} shrink-0 mt-0.5`}>
                <StatusIcon className={`h-4 w-4 ${status.text}`} />
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-foreground">{type.label}</span>
                  <Badge variant="outline" className={`text-[10px] h-5 ${status.text} ${status.border}`}>
                    {status.label}
                  </Badge>
                  {isNew && r.status !== 'pendiente' && (
                    <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
                  )}
                </div>

                {/* Details based on type */}
                {r.details && (
                  <div className="text-xs text-muted-foreground mt-1">
                    {r.type === 'vacation' && r.details.fecha_inicio && (
                      <span>
                        {format(new Date(r.details.fecha_inicio + 'T12:00:00'), "d MMM", { locale: es })}
                        {r.details.fecha_fin && ` — ${format(new Date(r.details.fecha_fin + 'T12:00:00'), "d MMM", { locale: es })}`}
                        {r.details.dias && ` · ${r.details.dias} días`}
                      </span>
                    )}
                    {r.type === 'advance' && r.details.monto && (
                      <span>${Number(r.details.monto).toLocaleString('es-MX')}</span>
                    )}
                    {r.type === 'justified_absence' && r.details.fecha && (
                      <span>{format(new Date(r.details.fecha + 'T12:00:00'), "d MMM yyyy", { locale: es })}</span>
                    )}
                    {r.type === 'schedule_change' && r.details.fecha && (
                      <span>
                        {format(new Date(r.details.fecha + 'T12:00:00'), "d MMM", { locale: es })}
                        {r.details.hora_entrada && ` · ${r.details.hora_entrada}`}
                        {r.details.hora_salida && ` - ${r.details.hora_salida}`}
                      </span>
                    )}
                  </div>
                )}

                {/* Reject reason */}
                {r.status === 'rechazado' && r.reject_reason && (
                  <div className="mt-2 px-3 py-2 rounded-lg bg-destructive/5 border border-destructive/10">
                    <p className="text-xs text-destructive font-medium">Motivo: {r.reject_reason}</p>
                  </div>
                )}

                {/* Timestamps */}
                <div className="flex items-center gap-3 mt-2 text-[11px] text-muted-foreground">
                  <span>Enviada {format(new Date(r.created_at), "d MMM, HH:mm", { locale: es })}</span>
                  {r.reviewed_at && (
                    <span>· Revisada {format(new Date(r.reviewed_at), "d MMM, HH:mm", { locale: es })}</span>
                  )}
                </div>
              </div>

              {/* Type icon */}
              <TypeIcon className={`h-4 w-4 ${type.color} shrink-0 mt-1 opacity-60`} />
            </div>
          </CardContent>
        </Card>
      </motion.div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-center space-y-3">
          <div className="relative mx-auto w-10 h-10">
            <div className="absolute inset-0 rounded-full border-2 border-primary/20" />
            <div className="absolute inset-0 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          </div>
          <p className="text-sm text-muted-foreground">Cargando mensajes...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold text-foreground flex items-center gap-2">
          <Bell className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
          Mensajes
        </h1>
        <p className="text-muted-foreground text-xs sm:text-sm mt-1">Notificaciones sobre tus solicitudes</p>
      </div>

      {requests.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <div className="h-16 w-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
              <Bell className="h-8 w-8 text-muted-foreground" />
            </div>
            <p className="font-medium text-foreground">Sin mensajes aún</p>
            <p className="text-sm text-muted-foreground mt-1 max-w-xs">
              Aquí aparecerán las notificaciones cuando tus solicitudes sean revisadas.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Reviewed (notifications) */}
          {reviewedRequests.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">
                Respuestas ({reviewedRequests.length})
              </h2>
              <div className="space-y-2">
                {reviewedRequests.map((r, i) => renderRequest(r, i))}
              </div>
            </div>
          )}

          {/* Pending */}
          {pendingRequests.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">
                En revisión ({pendingRequests.length})
              </h2>
              <div className="space-y-2">
                {pendingRequests.map((r, i) => renderRequest(r, i))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default PortalMessages;
