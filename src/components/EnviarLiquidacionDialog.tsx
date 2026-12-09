import { nombreEmpresa } from '@/lib/empresa';
import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Paperclip, Send } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  liquidacionId: string;
  employeeName: string;
  tipo: string;
}

const EnviarLiquidacionDialog = ({ open, onOpenChange, liquidacionId, employeeName, tipo }: Props) => {
  const tipoLabel = tipo === 'renuncia' ? 'Finiquito' : 'Liquidación';
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingRecipient, setLoadingRecipient] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (open) {
      setTo('');
      setLoadingRecipient(true);
      supabase.from('liquidaciones').select('employees(email)').eq('id', liquidacionId).maybeSingle()
        .then(({ data, error }) => {
          if (cancelled) return;
          const employee = data?.employees;
          setTo((Array.isArray(employee) ? employee[0]?.email : employee?.email) || '');
          setLoadingRecipient(false);
          if (error) toast.error('No se pudo consultar el correo registrado');
        });
      setSubject(`${tipoLabel} — ${employeeName}`);
      setBody(`Hola ${employeeName.split(' ')[0]},\n\nAdjuntamos el documento de ${tipoLabel.toLowerCase()} correspondiente. Cualquier duda, responde a este correo.\n\nSaludos,\n${nombreEmpresa()}`);
    }
    return () => { cancelled = true; };
  }, [open, employeeName, tipoLabel, liquidacionId]);

  const handleSend = async () => {
    if (!to.trim()) { toast.error('El empleado no tiene correo registrado'); return; }
    setSending(true);
    try {
      const { error } = await supabase.functions.invoke('send-liquidacion-email', {
        body: { liquidacionId, subject, message: body.replace(/\n/g, '<br/>') },
      });
      if (error) throw error;
      toast.success('Documento enviado por email');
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
          <DialogTitle className="flex items-center gap-2"><Send className="h-4 w-4" /> Enviar {tipoLabel.toLowerCase()} por email</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div>
            <Label>Correo registrado del empleado</Label>
            <Input className="admin-field rounded-lg" value={to} readOnly type="email" placeholder={loadingRecipient ? 'Consultando…' : 'Sin correo registrado'} />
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
            <span>Se adjuntará el PDF guardado de la {tipoLabel.toLowerCase()}.</span>
          </div>
        </div>
        <DialogFooter>
          <Button className="admin-touch rounded-lg" variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>Cancelar</Button>
          <Button className="admin-touch rounded-lg" onClick={handleSend} disabled={sending || loadingRecipient || !to.trim()}>{sending ? 'Enviando...' : 'Enviar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EnviarLiquidacionDialog;
