import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ClipboardList, Palmtree, TrendingUp, Package, ShoppingCart, ChevronRight, CheckCircle2 } from 'lucide-react';
import { usePendingRequestsCount } from '@/lib/useAdminCounts';
import { useQuery } from '@tanstack/react-query';
import { SCREEN_QUERY } from '@/lib/queryKeys';

type Row = { label: string; count: number; to: string; icon: any };

export default function AdminPendingCard() {
  // Comparte la consulta con el contador del menú lateral (misma query key)
  const { data: pendingRequests = 0 } = usePendingRequestsCount();
  // Read-only previews. Approval stays exclusively in Tasks with its existing confirmations.
  const { data: requests = [] } = useQuery({
    queryKey: ['admin-decision-previews', pendingRequests],
    queryFn: async () => {
      const { data, error } = await supabase.from('employee_requests')
        .select('id, type, details, employees(nombre, apellido)')
        .eq('status', 'pendiente').order('created_at').limit(5);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: rows = null } = useQuery({
    ...SCREEN_QUERY, queryKey: ['admin', 'dashboard', 'pending-counts', pendingRequests],
    queryFn: async (): Promise<Row[]> => {
    const since = new Date(Date.now() - 14 * 86400000).toISOString();
    const c = (q: any) => q.then((r: any) => r.count ?? 0);
    const [vac, sal, ped, tra, tic] = await Promise.all([
      c(supabase.from('vacations').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente')),
      c(supabase.from('salary_history').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente')),
      c(supabase.from('supply_orders').select('id', { count: 'exact', head: true }).eq('estado', 'enviado').is('consolidation_id', null)),
      c(supabase.from('supply_order_items').select('id', { count: 'exact', head: true }).eq('estado', 'en_transito')),
      c(supabase.from('purchase_tickets').select('id', { count: 'exact', head: true }).gte('created_at', since)),
    ]);
    return [
      { label: 'Solicitudes por aprobar', count: pendingRequests, to: '/tasks', icon: ClipboardList },
      { label: 'Vacaciones por aprobar', count: vac, to: '/vacations', icon: Palmtree },
      { label: 'Ajustes salariales pendientes', count: sal, to: '/novedades', icon: TrendingUp },
      { label: 'Pedidos de insumos sin consolidar', count: ped, to: '/supply-orders', icon: Package },
      { label: 'Insumos en tránsito', count: tra, to: '/supply-orders', icon: Package },
      { label: 'Tickets de compra (14 días)', count: tic, to: '/compras', icon: ShoppingCart },
    ];
    },
    placeholderData: (previous) => previous,
  });

  const shown = (rows || []).filter((r) => r.count > 0);

  return (
    <Card className="h-full rounded-lg shadow-elev-sm">
      <CardHeader className="pb-2"><CardTitle className="flex items-center justify-between gap-2 text-base">Requieren tu decisión<span className="text-sm tabular-nums text-primary">{shown.reduce((sum, row) => sum + row.count, 0)}</span></CardTitle></CardHeader>
      <CardContent className="space-y-1">
        {rows === null && <div className="h-24 animate-pulse rounded-lg bg-muted" />}
        {rows && shown.length === 0 && (
          <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground"><CheckCircle2 className="h-4 w-4 text-primary" />Todo al día</p>
        )}
        {requests.map(request => {
          const labels: Record<string, string> = { vacation: 'Vacaciones', advance: 'Adelanto', justified_absence: 'Falta justificada', schedule_change: 'Cambio de horario', branch_transfer: 'Cambio de sucursal', permission: 'Permiso', license: 'Licencia' };
          const details = request.details as Record<string, unknown> | null;
          const detail = [details?.fecha_inicio || details?.fecha, details?.fecha_fin, details?.monto ? `$${Number(details.monto).toLocaleString('es-MX')}` : '', details?.sucursal_destino, details?.motivo].filter(Boolean).join(' · ');
          return <Link key={request.id} to="/tasks" className="flex min-h-11 items-center justify-between gap-3 border-b border-border py-3 text-sm hover:bg-muted/50">
            <span className="min-w-0"><span className="block text-xs text-primary">{labels[request.type] || request.type}</span><span className="block break-words font-semibold">{request.employees?.nombre} {request.employees?.apellido}</span><span className="block break-words text-xs text-muted-foreground">{detail || 'Solicitud pendiente de revisión'}</span></span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Link>;
        })}
        {shown.filter(row => row.to !== '/tasks' || requests.length === 0 || pendingRequests > requests.length).map((r) => (
          <Link key={r.label} to={r.to} className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm hover:bg-muted/50">
            <span className="flex items-center gap-2"><r.icon className="h-4 w-4 text-muted-foreground" />{r.label}</span>
            <span className="flex items-center gap-1 font-semibold">{r.count}<ChevronRight className="h-3 w-3 text-muted-foreground" /></span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}
