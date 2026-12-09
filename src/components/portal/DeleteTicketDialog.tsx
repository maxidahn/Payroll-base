import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

export default function DeleteTicketDialog({ ticketId, onClose, onDeleted }: {
  ticketId: string | null; onClose: () => void; onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    if (!ticketId || busy) return;
    setBusy(true);
    try {
      const { data: photoPath, error } = await supabase.rpc('delete_purchase_ticket_complete', { p_ticket_id: ticketId });
      if (error) throw error;
      if (photoPath) {
        let photoError = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          const result = await supabase.storage.from('purchase_tickets').remove([photoPath]);
          photoError = result.error;
          if (!photoError) break;
        }
        if (photoError) toast.warning('Ticket y detalles eliminados, pero no se pudo borrar la foto.', { description: 'La foto sigue guardada; su limpieza quedó pendiente.' });
        else toast.success('Ticket, detalles y foto eliminados');
      } else toast.success('Ticket y detalles eliminados');
      onDeleted(); onClose();
    } catch (e) { toast.error(e instanceof Error ? e.message : (e as { message?: string })?.message || 'No se pudo eliminar el ticket'); }
    finally { setBusy(false); }
  };
  return <AlertDialog open={!!ticketId} onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>¿Eliminar ticket y todos sus detalles?</AlertDialogTitle>
        <AlertDialogDescription>Se eliminarán el gasto, los artículos, el reparto entre sucursales y la foto. No se puede deshacer. Si el ticket ya envió stock, no se eliminará para evitar alterar el inventario.</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button variant="destructive" onClick={remove} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Trash2 className="h-4 w-4 mr-2" />}Eliminar ticket</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}