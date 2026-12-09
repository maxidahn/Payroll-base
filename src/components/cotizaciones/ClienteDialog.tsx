import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface ClienteForm {
  id?: string;
  empresa: string;
  contacto_nombre: string;
  contacto_email: string;
  contacto_telefono?: string | null;
  rfc?: string | null;
  notas?: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initial?: ClienteForm | null;
  onSaved?: (c: ClienteForm) => void;
}

const empty: ClienteForm = {
  empresa: '', contacto_nombre: '', contacto_email: '',
  contacto_telefono: '', rfc: '', notas: '',
};

const ClienteDialog = ({ open, onOpenChange, initial, onSaved }: Props) => {
  const [form, setForm] = useState<ClienteForm>(empty);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setForm(initial ? { ...empty, ...initial } : empty);
  }, [open, initial]);

  const handleSave = async () => {
    if (!form.empresa.trim() || !form.contacto_nombre.trim() || !form.contacto_email.trim()) {
      toast.error('Empresa, nombre de contacto y email son obligatorios');
      return;
    }
    setSaving(true);
    const payload = {
      empresa: form.empresa.trim(),
      contacto_nombre: form.contacto_nombre.trim(),
      contacto_email: form.contacto_email.trim(),
      contacto_telefono: form.contacto_telefono || null,
      rfc: form.rfc || null,
      notas: form.notas || null,
    };
    const { data, error } = form.id
      ? await supabase.from('cotizacion_clientes').update(payload).eq('id', form.id).select().maybeSingle()
      : await supabase.from('cotizacion_clientes').insert(payload).select().maybeSingle();
    setSaving(false);
    if (error) {
      toast.error('Error al guardar cliente: ' + error.message);
      return;
    }
    toast.success(form.id ? 'Cliente actualizado' : 'Cliente creado');
    onSaved?.(data as ClienteForm);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-xl shadow-elev-lg">
        <DialogHeader>
          <DialogTitle>{form.id ? 'Editar cliente' : 'Nuevo cliente'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div>
            <Label>Empresa *</Label>
            <Input className="admin-field rounded-lg" value={form.empresa} onChange={(e) => setForm({ ...form, empresa: e.target.value })} />
          </div>
          <div>
            <Label>Nombre del contacto *</Label>
            <Input className="admin-field rounded-lg" value={form.contacto_nombre} onChange={(e) => setForm({ ...form, contacto_nombre: e.target.value })} />
          </div>
          <div>
            <Label>Email *</Label>
            <Input className="admin-field rounded-lg" type="email" value={form.contacto_email} onChange={(e) => setForm({ ...form, contacto_email: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Teléfono</Label>
              <Input className="admin-field rounded-lg" value={form.contacto_telefono || ''} onChange={(e) => setForm({ ...form, contacto_telefono: e.target.value })} />
            </div>
            <div>
              <Label>RFC</Label>
              <Input className="admin-field rounded-lg" value={form.rfc || ''} onChange={(e) => setForm({ ...form, rfc: e.target.value.toUpperCase() })} />
            </div>
          </div>
          <div>
            <Label>Notas</Label>
            <Textarea className="admin-field rounded-lg" rows={3} value={form.notas || ''} onChange={(e) => setForm({ ...form, notas: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button className="admin-touch rounded-lg" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button className="admin-touch rounded-lg" onClick={handleSave} disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ClienteDialog;
