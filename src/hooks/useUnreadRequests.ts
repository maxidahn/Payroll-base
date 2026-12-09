import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

const STORAGE_KEY = 'portal_requests_last_seen';

const getLastSeen = (): string => {
  try {
    return localStorage.getItem(STORAGE_KEY) || '1970-01-01T00:00:00Z';
  } catch {
    return '1970-01-01T00:00:00Z';
  }
};

export const useUnreadRequests = () => {
  const { employeeId } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnread = useCallback(async () => {
    if (!employeeId) return;
    const lastSeen = getLastSeen();

    const { count } = await supabase
      .from('employee_requests')
      .select('*', { count: 'exact', head: true })
      .eq('employee_id', employeeId)
      .in('status', ['aprobado', 'rechazado'])
      .gt('reviewed_at', lastSeen);

    setUnreadCount(count ?? 0);
  }, [employeeId]);

  useEffect(() => {
    fetchUnread();
  }, [fetchUnread]);

  const incrementUnread = useCallback(() => {
    setUnreadCount((prev) => prev + 1);
  }, []);

  const markAsRead = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, new Date().toISOString());
    setUnreadCount(0);
  }, []);

  return { unreadCount, markAsRead, incrementUnread, fetchUnread };
};
