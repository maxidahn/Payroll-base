import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

// Contadores compartidos entre el menú lateral y las tarjetas del inicio.
// Misma query key = una sola consulta aunque lo pidan varios componentes.

export const ADMIN_PENDING_REQUESTS_KEY = ['admin-pending-requests-count'] as const;
export const ADMIN_UNREAD_FEEDBACK_KEY = ['admin-unread-feedback-count'] as const;

export function usePendingRequestsCount(enabled = true) {
  return useQuery({
    queryKey: ADMIN_PENDING_REQUESTS_KEY,
    enabled,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('employee_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pendiente');
      if (error) throw error;
      return count ?? 0;
    },
  });
}

export function useUnreadFeedbackCount(enabled = true) {
  return useQuery({
    queryKey: ADMIN_UNREAD_FEEDBACK_KEY,
    enabled,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('feedback_comments')
        .select('id', { count: 'exact', head: true })
        .eq('leido', false);
      if (error) throw error;
      return count ?? 0;
    },
  });
}

export const ADMIN_PENDING_TICKETS_KEY = ['admin-pending-tickets-count'] as const;

/** Tickets de compra esperando aprobación del administrador. */
export function usePendingTicketsCount(enabled = true) {
  return useQuery({
    queryKey: ADMIN_PENDING_TICKETS_KEY,
    enabled,
    staleTime: 0,
    refetchInterval: 30000,
    refetchOnWindowFocus: 'always',
    queryFn: async () => {
      const { count, error } = await supabase
        .from('purchase_tickets')
        .select('id', { count: 'exact', head: true })
        .eq('estado', 'por_aprobar');
      if (error) throw error;
      return count ?? 0;
    },
  });
}
