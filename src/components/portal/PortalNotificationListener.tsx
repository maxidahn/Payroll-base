import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

const TYPE_LABELS: Record<string, string> = {
  vacation: 'vacaciones',
  advance: 'adelanto',
  justified_absence: 'licencia',
  schedule_change: 'cambio de horario',
};

interface Props {
  onNewNotification?: () => void;
}

const PortalNotificationListener = ({ onNewNotification }: Props) => {
  const { employeeId } = useAuth();
  const subscribedRef = useRef(false);

  useEffect(() => {
    if (!employeeId || subscribedRef.current) return;
    subscribedRef.current = true;

    const channel = supabase
      .channel('portal-request-updates')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'employee_requests',
          filter: `employee_id=eq.${employeeId}`,
        },
        (payload) => {
          const newStatus = payload.new.status;
          const oldStatus = (payload.old as any)?.status;

          if (oldStatus === 'pendiente' && (newStatus === 'aprobado' || newStatus === 'rechazado')) {
            const typeLabel = TYPE_LABELS[payload.new.type as string] || 'solicitud';

            if (newStatus === 'aprobado') {
              toast.success(`¡Tu solicitud de ${typeLabel} fue aprobada! ✅`, {
                duration: 8000,
                description: 'Puedes ver el detalle en tu dashboard.',
              });
            } else {
              const reason = payload.new.reject_reason;
              toast.error(`Tu solicitud de ${typeLabel} fue rechazada`, {
                duration: 10000,
                description: reason || 'Contacta a tu administrador para más información.',
              });
            }

            onNewNotification?.();
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      subscribedRef.current = false;
    };
  }, [employeeId, onNewNotification]);

  return null;
};

export default PortalNotificationListener;
