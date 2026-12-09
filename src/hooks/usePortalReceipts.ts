import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const PORTAL_RECEIPTS_KEY = ['portal-receipts-enabled'] as const;

export async function fetchPortalReceiptsEnabled(): Promise<boolean> {
  const { data, error } = await supabase.from('configuraciones').select('valor').eq('clave', 'portal_show_recibos').maybeSingle();
  if (error) throw error;
  return data?.valor === 'true';
}

export function usePortalReceipts() {
  return useQuery({
    queryKey: PORTAL_RECEIPTS_KEY,
    queryFn: fetchPortalReceiptsEnabled,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: 15000,
  });
}