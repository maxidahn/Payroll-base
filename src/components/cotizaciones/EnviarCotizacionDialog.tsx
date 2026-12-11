import { giroActual, nombreEmpresa } from '@/lib/empresa';
import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Paperclip, Send } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { CotizacionPDFData } from '@/lib/generateCotizacionPDF';
import { cotizacionTitulo } from '@/lib/cotizacionEvento';
// generateCotizacionPDF y blobToBase64 se importan dinámicamente al enviar (jspdf es pesado)

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  cotizacionId: string;
  pdfData: CotizacionPDFData;
  onSent?: () => void;
}

const EnviarCotizacionDialog = ({ open, onOpenChange, cotizacionId, pdfData, onSent }: Props) => {
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (open) {
      setTo(pdfData.cliente.contacto_email);
      setSubject(`Cotización ${nombreEmpresa()} — ${cotizacionTitulo(pdfData.tipo_evento, pdfData.num_pax, giroActual().cotizacion.conPersonas).replace('PRESUPUESTO SERVICIO — ', '').replace('PRESUPUESTO — ', '')}`);
      setBody(`Hola ${pdfData.cliente.contacto_nombre},\n\nTe compartimos la cotización solicitada para ${giroActual().cotizacion.motivo}. Estamos disponibles para resolver cualquier consulta.\n\n¡Gracias por confiar en ${nombreEmpresa()}!`);
    }
  }, [open, pdfData]);

  const handleSend = async () => {
    if (!to.trim()) { toast.error('El cliente no tiene correo registrado'); return; }
    setSending(true);
    try {
      const { generateCotizacionPDF, blobToBase64 } = await import('@/lib/generateCotizacionPDF');
      const blob = await generateCotizacionPDF(pdfData);
      const pdfBase64 = await blobToBase64(blob);
      const { error } = await supabase.functions.invoke('send-cotizacion-email', {
        body: { cotizacionId, subject, message: body, pdfBase64, folio: pdfData.folio },
      });
      if (error) throw error;
      toast.success('Cotización enviada por email');
      onSent?.();
      onOpenChange(false);
    } catch (e: any) {
      toast.error('Error al enviar: ' + (e?.message || 'desconocido'));
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-xl shadow-elev-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Send className="h-4 w-4" /> Enviar cotización por email</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div>
            <Label>Correo registrado del cliente</Label>
            <Input className="admin-field rounded-lg" value={to} readOnly type="email" placeholder="Sin correo registrado" />
          </div>
          <div>
            <Label>Asunto</Label>
            <Input className="admin-field rounded-lg" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div>
            <Label>Mensaje</Label>
            <Textarea className="admin-field rounded-lg" rows={6} value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground border rounded-lg p-2 bg-muted/40">
            <Paperclip className="h-4 w-4" />
            <span>Adjunto: <strong>{pdfData.folio}.pdf</strong></span>
          </div>
        </div>
        <DialogFooter>
          <Button className="admin-touch rounded-lg" variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>Cancelar</Button>
          <Button className="admin-touch rounded-lg" onClick={handleSend} disabled={sending || !to.trim()}>{sending ? 'Enviando...' : 'Enviar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EnviarCotizacionDialog;
