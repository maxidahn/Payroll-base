import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import BranchExpenses from '@/components/gastos/BranchExpenses';

/** Gastos de la sucursal del líder. */
export default function PortalBranchExpenses() {
  const { employeeId } = useAuth();
  const q = useQuery({
    queryKey: ['gastos-sucursal', 'lider', employeeId], enabled: !!employeeId,
    queryFn: async () => {
      const { data, error } = await supabase.from('employees').select('sucursal, es_lider_sucursal').eq('id', employeeId!).maybeSingle();
      if (error) throw error;
      return data as { sucursal: string | null; es_lider_sucursal: boolean | null } | null;
    },
  });
  if (!employeeId || q.isLoading) return <Loader2 role="status" aria-label="Cargando" className="m-6 h-5 w-5 animate-spin motion-reduce:animate-none" />;
  if (!q.data?.es_lider_sucursal) return <p className="p-6 text-sm">Esta sección es para líderes de sucursal.</p>;
  if (!q.data.sucursal) return <p className="p-6 text-sm">Tu ficha no tiene sucursal asignada.</p>;
  return <BranchExpenses sucursalLider={q.data.sucursal} />;
}
