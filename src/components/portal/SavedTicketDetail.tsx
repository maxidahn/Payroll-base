import { useEffect, useState } from 'react';
import TicketDocumentViewer from './TicketDocumentViewer';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2, PackageCheck, Trash2 } from 'lucide-react';
import { ticketEstadoLabel, ticketEditable, ticketDeletable, ticketReviewAccessible } from '@/lib/ticketStatus';

export interface SavedTicket {
  id: string;
  proveedor: string;
  fecha_ticket: string;
  total: number;
  sucursal: string;
  es_gasto_general?: boolean;
  imagen_url: string | null;
  inventario_enviado_at: string | null;
  estado?: string;
  rechazo_nota?: string | null;
}

const money = (n: number) => Number(n).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });

export default function SavedTicketDetail({ ticket, canStock, onClose, onReview, onDelete }: {
  ticket: SavedTicket | null; canStock: boolean; onClose: () => void; onReview: (id: string) => void; onDelete: (id: string) => void;
}) {
  const { isAdmin } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [image, setImage] = useState('');
  const [items, setItems] = useState<{ id: string; descripcion: string; cantidad: number; importe: number }[]>([]);
  const [allocations, setAllocations] = useState<{ sucursal: string; porcentaje: number; importe: number }[]>([]);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!ticket) return;
    let active = true;
    setLoading(true); setError(''); setImage(''); setItems([]); setAllocations([]); setNotes('');
    const load = async () => {
      try {
        const [lines, splits, row, photo] = await Promise.all([
          supabase.from('purchase_ticket_items').select('id, descripcion, cantidad, importe').eq('ticket_id', ticket.id).order('orden'),
          supabase.from('purchase_ticket_allocations').select('sucursal, porcentaje, importe').eq('ticket_id', ticket.id),
          supabase.from('purchase_tickets').select('notas').eq('id', ticket.id).single(),
          ticket.imagen_url ? supabase.storage.from('purchase_tickets').createSignedUrl(ticket.imagen_url, 3600) : Promise.resolve(null),
        ]);
        if (lines.error || splits.error || row.error) throw new Error('No se pudo cargar el detalle. Cierra y vuelve a intentar.');
        if (!active) return;
        setItems(lines.data || []); setAllocations(splits.data || []); setNotes(row.data?.notas || '');
        setImage(photo?.data?.signedUrl || '');
        if (photo?.error) setError('No se pudo cargar la foto del ticket.');
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'No se pudo cargar el ticket');
      } finally { if (active) setLoading(false); }
    };
    void load();
    return () => { active = false; };
  }, [ticket]);

  return <Dialog open={!!ticket} onOpenChange={(open) => !open && onClose()}>
    <DialogContent className="sm:max-w-[96vw] lg:max-w-[1280px] max-h-[94dvh] sm:max-h-[94dvh] overflow-y-auto">
      <DialogHeader><DialogTitle className="pr-6 break-words">{ticket?.proveedor || 'Detalle del ticket'}</DialogTitle></DialogHeader>
      {ticket && <>
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <span>{new Date(ticket.fecha_ticket + 'T12:00:00').toLocaleDateString('es-MX')} · {ticket.es_gasto_general ? 'Gasto general' : ticket.sucursal}</span>
          <strong>{money(ticket.total)}</strong>
        </div>
        <p className="text-sm text-muted-foreground">{ticketEstadoLabel(ticket.estado)}</p>
        {ticket.estado === 'rechazado' && ticket.rechazo_nota && <p role="alert" className="text-sm text-destructive">Nota del administrador: {ticket.rechazo_nota}</p>}
        {loading ? <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div> : <>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className={`grid min-w-0 gap-5 ${image ? 'lg:grid-cols-2' : ''}`}>
          {image && <div className="min-w-0 lg:sticky lg:top-0 lg:self-start"><TicketDocumentViewer src={image} pdf={/\.pdf$/i.test(ticket.imagen_url || '')} /></div>}
          <div className="min-w-0 space-y-4">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Artículos del ticket</h3>
            {items.length === 0 && !error && <p className="text-sm text-muted-foreground">Sin artículos registrados</p>}
            {items.map((item) => <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-border py-2 text-sm">
              <div className="min-w-0"><p className="break-words">{item.descripcion}</p><p className="text-muted-foreground">Cantidad: {item.cantidad}</p></div>
              <span>{money(item.importe)}</span>
            </div>)}
          </div>
          {allocations.length > 0 && <div className="space-y-2">
            <h3 className="text-sm font-semibold">Reparto del gasto</h3>
            {allocations.map((a) => <div key={a.sucursal} className="flex flex-wrap justify-between gap-2 text-sm"><span>{a.sucursal} · {a.porcentaje}%</span><span>{money(a.importe)}</span></div>)}
          </div>}
          {notes && <p className="text-sm break-words">{notes}</p>}
          {(canStock || ticket.estado === 'rechazado' || ticket.estado === 'borrador') && items.length > 0 && ticketReviewAccessible(ticket.estado, ticket.inventario_enviado_at, isAdmin) && <Button className="w-full" onClick={() => onReview(ticket.id)}><PackageCheck className="mr-2 h-4 w-4" />{ticketEditable(ticket.estado) ? (ticket.estado === 'por_aprobar' ? 'Revisar ticket' : 'Revisar y enviar a aprobación') : 'Ver ticket'}</Button>}
          {ticketDeletable(ticket.estado) && <Button variant="destructive" className="w-full" onClick={() => onDelete(ticket.id)}><Trash2 className="mr-2 h-4 w-4" />Eliminar ticket</Button>}
          </div></div>
        </>}
      </>}
      <Button variant="outline" onClick={onClose}>Cerrar</Button>
    </DialogContent>
  </Dialog>;
}