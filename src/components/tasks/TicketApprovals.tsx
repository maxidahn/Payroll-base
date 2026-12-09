import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Loader2, Receipt, Ban, CheckCircle2 } from 'lucide-react';
import { FilterChips } from '@/components/admin/QuickSheet';
import { EmptyState } from '@/components/admin/EmptyState';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { toast } from 'sonner';
import TicketReview from '@/components/portal/TicketReview';
import { ticketEstadoLabel } from '@/lib/ticketStatus';
import { ADMIN_PENDING_TICKETS_KEY } from '@/lib/useAdminCounts';

const money = (n: number) => Number(n).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
const TONES: Record<string, 'primary' | 'warm' | 'destructive' | 'muted'> = { por_aprobar: 'warm', aprobado: 'primary', rechazado: 'destructive', anulado: 'muted' };
const FILTERS = [['por_aprobar', 'Por aprobar'], ['aprobado', 'Aprobados'], ['rechazado', 'Rechazados'], ['anulado', 'Anulados']] as const;

/** Tareas → Tickets por aprobar (admin y RRHH). */
export default function TicketApprovals() {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const estado = FILTERS.some(([k]) => k === params.get('ticket_estado')) ? params.get('ticket_estado')! : 'por_aprobar';
  const setEstado = (v: string) => { const n = new URLSearchParams(params); if (v === 'por_aprobar') n.delete('ticket_estado'); else n.set('ticket_estado', v); setParams(n, { replace: true }); };
  const [open, setOpen] = useState<string | null>(null);
  const [anular, setAnular] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [busy, setBusy] = useState(false);

  const { data: tickets = [], isLoading, refetch } = useQuery({
    queryKey: ['ticket-approvals', estado],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_tickets')
        .select('id, numero_ticket, proveedor, fecha_ticket, total, sucursal, es_gasto_general, imagen_url, capturado_por_user, rechazo_nota, aprobado_at, aprobado_por, employees:capturado_por(nombre, apellido), purchase_ticket_allocations(sucursal)')
        .eq('estado', estado).order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      const paths = (data || []).map((t: any) => t.imagen_url).filter(Boolean);
      const { data: urls } = paths.length ? await supabase.storage.from('purchase_tickets').createSignedUrls(paths, 3600) : { data: [] as any[] };
      const byPath = Object.fromEntries((urls || []).map((u: any) => [u.path, u.signedUrl]));
      // Resuelve el nombre de quien aprobó cada ticket
      const reviewerIds = [...new Set((data || []).map((t: any) => t.aprobado_por).filter(Boolean) as string[])];
      const nameByUser: Record<string, string> = {};
      if (reviewerIds.length) {
        const { data: reviewers } = await supabase.rpc('get_reviewer_names', { _ids: reviewerIds });
        reviewers?.forEach((r: any) => { nameByUser[r.user_id] = r.nombre; });
      }
      return (data || []).map((t: any) => ({ ...t, foto: t.imagen_url ? byPath[t.imagen_url] : null, aprobadoPor: t.aprobado_por ? (nameByUser[t.aprobado_por] || 'Administrador') : null }));
    },
  });

  const changed = () => { void refetch(); qc.invalidateQueries({ queryKey: ADMIN_PENDING_TICKETS_KEY }); };

  const doAnular = async () => {
    if (motivo.trim().length < 3) return toast.error('Escribe el motivo');
    setBusy(true);
    const { error } = await supabase.rpc('anular_ticket_compra', { p_ticket_id: anular!, p_motivo: motivo.trim() });
    setBusy(false);
    if (error) return toast.error('No se pudo anular', { description: error.message });
    toast.success('Ticket anulado');
    setAnular(null); setMotivo(''); changed();
  };

  return (
    <div className="space-y-4">
      <TicketReview ticketId={open} canApprove onClose={() => setOpen(null)} onChanged={changed} />
      <Dialog open={!!anular} onOpenChange={(o) => !o && setAnular(null)}>
        <DialogContent className="rounded-xl shadow-elev-lg">
          <DialogHeader><DialogTitle>Anular ticket</DialogTitle><DialogDescription>El ticket queda anulado y deja de contar como gasto aprobado.</DialogDescription></DialogHeader>
          <Textarea className="admin-field rounded-lg" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} placeholder="Motivo" />
          <div className="flex justify-end gap-2">
            <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setAnular(null)} disabled={busy}>Cancelar</Button>
            <Button className="admin-touch rounded-lg" variant="destructive" onClick={doAnular} disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Anular</Button>
          </div>
        </DialogContent>
      </Dialog>

      <FilterChips<string> label="Estado del ticket" value={estado} onChange={setEstado} options={FILTERS.map(([k, l]) => ({ value: k, label: l }))} />

      {isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin" /></div>
        : tickets.length === 0 ? (
          <div className="rounded-xl border border-border bg-card shadow-elev-sm">
            {estado === 'por_aprobar'
              ? <EmptyState icon={CheckCircle2} title="Todo al día" text="No hay tickets por aprobar." />
              : <EmptyState icon={Receipt} text="No hay tickets en esta lista" />}
          </div>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm">
            {tickets.map((t: any) => {
              const sucs = t.es_gasto_general && t.purchase_ticket_allocations?.length ? t.purchase_ticket_allocations.map((a: any) => a.sucursal).join(', ') : t.sucursal;
              const quien = t.employees ? `${t.employees.nombre} ${t.employees.apellido || ''}`.trim() : 'Administrador';
              const fecha = new Date(t.fecha_ticket + 'T12:00:00').toLocaleDateString('es-MX');
              return (
                <li key={t.id} className="flex items-stretch">
                  {/* Escritorio: miniatura del original; en móvil el original se ve dentro de la revisión */}
                  <div className="hidden shrink-0 items-center pl-3 lg:flex">
                    {t.foto ? <a href={t.foto} target="_blank" rel="noreferrer"><img src={t.foto} alt={`Ticket de ${t.proveedor}`} loading="lazy" className="h-10 w-10 rounded-lg border border-border object-cover" /></a>
                      : <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted"><Receipt className="h-4 w-4 text-muted-foreground" aria-hidden="true" /></div>}
                  </div>
                  <button type="button" onClick={() => setOpen(t.id)} aria-label={`${estado === 'por_aprobar' ? 'Revisar' : 'Ver'} ticket de ${t.proveedor}`}
                    className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring lg:min-h-12 lg:px-3 lg:py-2">
                    <span className="min-w-0 flex-1 lg:flex lg:flex-wrap lg:items-baseline lg:gap-x-3">
                      <span className="block truncate font-semibold">{t.proveedor}{t.numero_ticket && <span className="font-normal text-muted-foreground"> · #{t.numero_ticket}</span>}</span>
                      <span className="block truncate text-sm text-muted-foreground">{sucs} · {quien}</span>
                      <span className="block truncate text-xs tabular-nums text-muted-foreground">{fecha}{estado === 'aprobado' && t.aprobadoPor && ` · Aprobó: ${t.aprobadoPor}`}</span>
                      {t.rechazo_nota && estado !== 'por_aprobar' && <span className="block text-xs text-muted-foreground lg:basis-full">{t.rechazo_nota}</span>}
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1 lg:flex-row-reverse lg:items-center lg:gap-4">
                      <span className="font-semibold tabular-nums">{money(t.total)}</span>
                      <StatusIndicator tone={TONES[estado] ?? 'muted'}>{ticketEstadoLabel(estado).split(' · ')[0]}</StatusIndicator>
                    </span>
                  </button>
                  {estado === 'aprobado' && isAdmin && (
                    <Button variant="ghost" className="h-11 w-11 shrink-0 self-center rounded-lg p-0 text-muted-foreground lg:mr-2 lg:h-9 lg:w-auto lg:px-3" aria-label={`Anular ticket: ${t.proveedor}`} onClick={() => { setAnular(t.id); setMotivo(''); }}>
                      <Ban className="h-4 w-4 lg:mr-1" aria-hidden="true" /><span className="hidden lg:inline">Anular</span>
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
