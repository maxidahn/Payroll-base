import { useEffect, useState } from 'react';
import TicketDocumentViewer from './TicketDocumentViewer';
import { useQueryClient } from '@tanstack/react-query';
import { ADMIN_PENDING_TICKETS_KEY } from '@/lib/useAdminCounts';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Send, CheckCircle2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { ticketEstadoLabel } from '@/lib/ticketStatus';

interface Line { id: string; descripcion: string; cantidad: number; importe: number }

const money = (n: number) => Number(n).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });

/**
 * Revisión de un ticket de compra: documento original, renglones y total.
 * Quien capturó lo envía a aprobación; admin/RRHH aprueban (RPC en servidor) o rechazan con motivo.
 */
const TicketReview = ({ ticketId, onClose, canApprove = false, onChanged }: {
  ticketId: string | null; onClose: () => void; canApprove?: boolean; onChanged?: () => void;
}) => {
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [estado, setEstado] = useState('borrador');
  const [rechazo, setRechazo] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [nota, setNota] = useState('');
  const [document, setDocument] = useState<{ src: string; pdf: boolean } | null>(null);

  useEffect(() => {
    if (!ticketId) return;
    let alive = true;
    (async () => {
      setDocument(null); setLoading(true); setLines([]); setRejecting(false); setNota('');
      const [{ data: t }, { data: its }] = await Promise.all([
        supabase.from('purchase_tickets').select('estado, rechazo_nota, imagen_url').eq('id', ticketId).maybeSingle(),
        supabase.from('purchase_ticket_items').select('id, descripcion, cantidad, importe').eq('ticket_id', ticketId).order('orden'),
      ]);
      if (!alive) return;
      if (t?.imagen_url) {
        const photo = await supabase.storage.from('purchase_tickets').createSignedUrl(t.imagen_url, 3600);
        if (photo.data?.signedUrl) setDocument({ src: photo.data.signedUrl, pdf: /\.pdf$/i.test(t.imagen_url) });
        else toast.error('No se pudo cargar el documento original.');
      }
      setLines((its || []).map((l) => ({ id: l.id, descripcion: l.descripcion, cantidad: Number(l.cantidad) || 0, importe: Number(l.importe) || 0 })));
      setEstado(t?.estado || 'borrador'); setRechazo(t?.rechazo_nota || null);
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [ticketId]);

  const done = () => { void queryClient.invalidateQueries({ queryKey: ADMIN_PENDING_TICKETS_KEY }); onChanged?.(); onClose(); };
  const total = lines.reduce((s, l) => s + l.importe, 0);
  const locked = estado === 'aprobado' || estado === 'anulado';

  const sendToApproval = async () => {
    if (!ticketId) return;
    setBusy(true);
    const { error } = await supabase.from('purchase_tickets').update({ estado: 'por_aprobar' }).eq('id', ticketId);
    setBusy(false);
    if (error) return toast.error('No se pudo enviar', { description: error.message });
    toast.success('Enviado a aprobación', { description: 'Un administrador lo revisará.' });
    done();
  };
  const approve = async () => {
    if (!ticketId) return;
    setBusy(true);
    const { error } = await supabase.rpc('aprobar_ticket_compra', { p_ticket_id: ticketId });
    setBusy(false);
    if (error) return toast.error('No se pudo aprobar', { description: error.message });
    toast.success('Ticket aprobado');
    done();
  };
  const reject = async () => {
    if (!ticketId) return;
    if (nota.trim().length < 3) return toast.error('Escribe por qué se rechaza');
    setBusy(true);
    const { error } = await supabase.from('purchase_tickets').update({ estado: 'rechazado', rechazo_nota: nota.trim() }).eq('id', ticketId);
    setBusy(false);
    if (error) return toast.error('No se pudo rechazar', { description: error.message });
    toast.success('Ticket devuelto a quien lo capturó');
    done();
  };

  return (
    <Dialog open={!!ticketId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[96vw] lg:max-w-[1200px] max-h-[94dvh] sm:max-h-[94dvh] overflow-y-auto p-4 sm:p-5">
        <DialogHeader>
          <DialogTitle>Ticket de compra</DialogTitle>
          <DialogDescription>{lines.length} renglones · {ticketEstadoLabel(estado)}</DialogDescription>
        </DialogHeader>
        <div className={document ? 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]' : ''}>
          {document && <div className="min-w-0 lg:sticky lg:top-0 lg:self-start"><TicketDocumentViewer src={document.src} pdf={document.pdf} /></div>}
          <div className="min-w-0 space-y-3">
            {estado === 'rechazado' && rechazo && <p role="alert" className="text-sm rounded-md border border-destructive/40 bg-destructive/10 p-2 text-destructive">Rechazado: {rechazo}</p>}
            {loading ? (
              <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
            ) : (
              <div className="rounded-lg border divide-y">
                {lines.map((l) => (
                  <div key={l.id} className="flex items-start justify-between gap-3 p-3 text-sm">
                    <div className="min-w-0"><p className="font-medium break-words">{l.descripcion}</p><p className="text-muted-foreground">Cantidad: {l.cantidad}</p></div>
                    <p className="shrink-0 tabular-nums">{money(l.importe)}</p>
                  </div>
                ))}
                {!lines.length && <p className="p-3 text-sm text-muted-foreground">Sin renglones capturados.</p>}
                {lines.length > 0 && <div className="flex justify-between p-3 text-sm font-semibold"><span>Total</span><span className="tabular-nums">{money(total)}</span></div>}
              </div>
            )}
            {rejecting && <Textarea aria-label="Motivo del rechazo" placeholder="¿Por qué se rechaza?" value={nota} onChange={(e) => setNota(e.target.value)} />}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          {locked ? (
            <Button onClick={onClose}>Cerrar</Button>
          ) : canApprove && estado === 'por_aprobar' ? (
            rejecting ? (
              <>
                <Button variant="outline" onClick={() => setRejecting(false)} disabled={busy}>Cancelar</Button>
                <Button variant="destructive" onClick={reject} disabled={busy}>Rechazar ticket</Button>
              </>
            ) : (
              <>
                <Button variant="ghost" onClick={onClose} disabled={busy}>Cerrar</Button>
                <Button variant="outline" onClick={() => setRejecting(true)} disabled={busy || loading}><XCircle className="h-4 w-4 mr-2" />Rechazar</Button>
                <Button onClick={approve} disabled={busy || loading || !lines.length}><CheckCircle2 className="h-4 w-4 mr-2" />Aprobar</Button>
              </>
            )
          ) : (
            <>
              <Button variant="ghost" onClick={onClose} disabled={busy}>Cerrar</Button>
              {estado !== 'por_aprobar' && <Button onClick={sendToApproval} disabled={busy || loading || !lines.length}><Send className="h-4 w-4 mr-2" />Enviar a aprobación</Button>}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default TicketReview;
