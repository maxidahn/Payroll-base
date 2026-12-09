import { PrivateImage } from '@/components/PrivateImage';
import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { Loader2, Search } from 'lucide-react';
import { useKudoCategories } from '@/hooks/useKudos';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSent?: () => void;
}

interface EmpOpt { id: string; nombre: string; apellido: string; sucursal: string | null; avatar_url: string | null; }

const SendKudoDialog = ({ open, onOpenChange, onSent }: Props) => {
  const { employeeId } = useAuth();
  const categories = useKudoCategories();
  const [employees, setEmployees] = useState<EmpOpt[]>([]);
  const [search, setSearch] = useState('');
  const [toEmployee, setToEmployee] = useState<string>('');
  const [category, setCategory] = useState<string>('');
  const [message, setMessage] = useState('');
  const [notifyManager, setNotifyManager] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open) return;
    supabase
      .from('employees')
      .select('id, nombre, apellido, sucursal, avatar_url')
      .eq('activo', true)
      .neq('id', employeeId || '')
      .order('nombre')
      .then(({ data }) => setEmployees((data as any) || []));
    setSearch(''); setToEmployee(''); setCategory(''); setMessage(''); setNotifyManager(true);
  }, [open, employeeId]);

  const filtered = employees.filter((e) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${e.nombre} ${e.apellido}`.toLowerCase().includes(q) || (e.sucursal || '').toLowerCase().includes(q);
  });

  const handleSend = async () => {
    if (!toEmployee) { toast.error('Elige a un compañero'); return; }
    if (!category) { toast.error('Elige una categoría'); return; }
    if (message.trim().length === 0) { toast.error('Escribe un mensaje'); return; }
    setSending(true);
    const { error } = await supabase.rpc('create_kudo', {
      p_to_employee_id: toEmployee,
      p_category: category,
      p_message: message.trim(),
      p_notify_manager: notifyManager,
    });
    setSending(false);
    if (error) {
      toast.error(error.message || 'No se pudo enviar el reconocimiento');
      return;
    }
    toast.success('¡Reconocimiento enviado! 👏');
    onOpenChange(false);
    onSent?.();
  };

  const selectedEmp = employees.find((e) => e.id === toEmployee);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">👏 Reconocer a un compañero</DialogTitle>
          <DialogDescription>Tu mensaje será visible para todo el equipo.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>¿A quién quieres reconocer?</Label>
            {!selectedEmp ? (
              <>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por nombre o sucursal..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <div className="max-h-48 overflow-y-auto border rounded-md divide-y">
                  {filtered.length === 0 && (
                    <p className="p-3 text-sm text-muted-foreground text-center">Sin resultados</p>
                  )}
                  {filtered.slice(0, 20).map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setToEmployee(e.id)}
                      className="w-full p-2 text-left hover:bg-accent flex items-center gap-2"
                    >
                      <div className="h-8 w-8 rounded-full bg-muted overflow-hidden flex items-center justify-center text-xs font-semibold">
                        {e.avatar_url ? (
                          <PrivateImage bucket="employee_avatars" src={e.avatar_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          (e.nombre[0] || '') + (e.apellido[0] || '')
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{e.nombre} {e.apellido}</p>
                        {e.sucursal && <p className="text-xs text-muted-foreground truncate">{e.sucursal}</p>}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between gap-2 p-2 rounded-md border bg-accent/30">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="h-8 w-8 rounded-full bg-muted overflow-hidden flex items-center justify-center text-xs font-semibold">
                    {selectedEmp.avatar_url ? (
                      <PrivateImage bucket="employee_avatars" src={selectedEmp.avatar_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      (selectedEmp.nombre[0] || '') + (selectedEmp.apellido[0] || '')
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{selectedEmp.nombre} {selectedEmp.apellido}</p>
                    {selectedEmp.sucursal && <p className="text-xs text-muted-foreground truncate">{selectedEmp.sucursal}</p>}
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setToEmployee('')}>Cambiar</Button>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Categoría</Label>
            <div className="grid grid-cols-2 gap-2">
              {categories.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setCategory(c.key)}
                  className={`p-2 rounded-md border text-sm text-left transition-colors ${
                    category === c.key ? 'border-primary bg-primary/10' : 'border-border hover:bg-accent'
                  }`}
                >
                  <span className="mr-1">{c.emoji}</span>
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Mensaje</Label>
              <span className={`text-xs ${message.length > 200 ? 'text-destructive' : 'text-muted-foreground'}`}>
                {message.length}/200
              </span>
            </div>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, 200))}
              placeholder="Ej: ¡Gracias por cubrir mi turno el sábado!"
              rows={3}
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-md border bg-muted/30">
            <div>
              <p className="text-sm font-medium">Notificar al encargado</p>
              <p className="text-xs text-muted-foreground">Que también lo vea el responsable de la sucursal</p>
            </div>
            <Switch checked={notifyManager} onCheckedChange={setNotifyManager} />
          </div>

          <Button onClick={handleSend} disabled={sending} className="w-full">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Enviar reconocimiento 👏'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SendKudoDialog;
